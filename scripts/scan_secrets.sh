#!/usr/bin/env bash
#
# scan_secrets.sh - Secret scanning and forbidden file guardrail using Gitleaks
# Modes: push, staged, dir, history, install-hook
#

set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CONFIG_FILE="${REPO_ROOT}/.gitleaks.toml"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
}

check_gitleaks_installed() {
    if ! command -v gitleaks >/dev/null 2>&1; then
        log_error "Gitleaks is not installed or not in PATH."
        echo "" >&2
        echo "To install Gitleaks:" >&2
        echo "  - macOS:   brew install gitleaks" >&2
        echo "  - Linux:   curl -sSfL https://github.com/gitleaks/gitleaks/releases/latest/download/gitleaks_linux_x64.tar.gz | tar -xz -C /usr/local/bin gitleaks" >&2
        echo "             or download from https://github.com/gitleaks/gitleaks/releases" >&2
        echo "  - Go:      go install github.com/gitleaks/gitleaks/v8@latest" >&2
        exit 1
    fi
}

is_forbidden_file() {
    local file="$1"
    local base
    base="$(basename "$file")"

    # .env files: forbidden unless ending in .template or .example
    if [[ "$base" =~ ^\.env(\..+)?$ ]]; then
        if [[ "$base" =~ \.(template|example)$ ]]; then
            return 1
        fi
        return 0
    fi

    # Certificates, keys, credential stores
    if [[ "$base" =~ \.(key|pem|pkcs12|pfx|p12|kdbx)$ ]]; then
        return 0
    fi

    # Credential JSON files (e.g. service_account.json, gcp-credentials.json)
    if [[ "$base" =~ \.json$ ]]; then
        if [[ "$base" =~ (credentials?|service[-_]?account|client[-_]?secret|private[-_]?key|gcp[-_]?creds) ]]; then
            return 0
        fi
    fi

    # SSH / TLS private key naming conventions
    if [[ "$base" =~ ^(id_rsa|id_ecdsa|id_ed25519|id_dsa)$ ]]; then
        return 0
    fi

    return 1
}

check_forbidden_file_list() {
    local files=("$@")
    local forbidden_found=0

    for file in "${files[@]}"; do
        [ -z "$file" ] && continue
        if is_forbidden_file "$file"; then
            log_error "Forbidden sensitive file detected: $file"
            forbidden_found=1
        fi
    done

    if [ "$forbidden_found" -ne 0 ]; then
        log_error "Commit / push aborted due to forbidden sensitive file paths."
        log_error "Remove the file(s) or add them to .gitignore before proceeding."
        return 1
    fi
    return 0
}

scan_dir() {
    check_gitleaks_installed
    log_info "Running secret scan on directory: ${REPO_ROOT}"

    # Check tracked and untracked files for forbidden patterns
    local tracked_files=()
    while IFS= read -r f; do
        [ -n "$f" ] && tracked_files+=("$f")
    done < <(git -C "$REPO_ROOT" ls-files)

    if ! check_forbidden_file_list "${tracked_files[@]}"; then
        exit 1
    fi

    # Run gitleaks dir with redact and config
    if ! gitleaks dir --config "$CONFIG_FILE" --redact --verbose "$REPO_ROOT"; then
        log_error "Gitleaks detected secret leaks in directory scan."
        exit 1
    fi

    log_success "Directory scan passed cleanly. No leaks found."
}

scan_staged() {
    check_gitleaks_installed
    log_info "Running secret scan on staged git changes..."

    # Get staged files
    local staged_files=()
    while IFS= read -r f; do
        [ -n "$f" ] && staged_files+=("$f")
    done < <(git -C "$REPO_ROOT" diff --cached --name-only --diff-filter=ACMR)

    if [ ${#staged_files[@]} -eq 0 ]; then
        log_info "No staged changes detected. Skipping."
        exit 0
    fi

    if ! check_forbidden_file_list "${staged_files[@]}"; then
        exit 1
    fi

    if ! gitleaks protect --staged --config "$CONFIG_FILE" --redact --verbose --source "$REPO_ROOT"; then
        log_error "Gitleaks detected secret leaks in staged changes."
        exit 1
    fi

    log_success "Staged changes scan passed cleanly. No leaks found."
}

scan_history() {
    check_gitleaks_installed
    log_info "Running secret scan on full git commit history..."

    if ! gitleaks git --config "$CONFIG_FILE" --redact --verbose "$REPO_ROOT"; then
        log_error "Gitleaks detected secret leaks in commit history."
        exit 1
    fi

    log_success "Full history scan passed cleanly. No leaks found."
}

scan_commit_range() {
    local range="$1"
    log_info "Scanning commit range: $range"

    # Get list of files modified in this commit range
    local range_files=()
    while IFS= read -r f; do
        [ -n "$f" ] && range_files+=("$f")
    done < <(git -C "$REPO_ROOT" log --name-only --format="" $range 2>/dev/null | sort -u || true)

    if [ ${#range_files[@]} -gt 0 ]; then
        if ! check_forbidden_file_list "${range_files[@]}"; then
            return 1
        fi
    fi

    if ! gitleaks git --log-opts="$range" --config "$CONFIG_FILE" --redact --verbose "$REPO_ROOT"; then
        log_error "Gitleaks detected secret leaks in commit range: $range"
        return 1
    fi

    return 0
}

scan_push() {
    check_gitleaks_installed
    log_info "Running pre-push secrets scan..."

    local scan_failed=0
    local has_stdin=0

    # If stdin is not a terminal, check if lines are available (pre-push hook format)
    if [ ! -t 0 ]; then
        while read -r local_ref local_sha remote_ref remote_sha; do
            [ -z "$local_ref" ] && continue
            has_stdin=1

            # Skip deletion of remote branches
            if [[ "$local_sha" =~ ^0+$ ]]; then
                log_info "Branch deletion detected ($remote_ref). Skipping scan."
                continue
            fi

            local range
            if [[ "$remote_sha" =~ ^0+$ ]]; then
                # New remote branch: scan commits not in any remote branch
                if [ -n "$(git -C "$REPO_ROOT" for-each-ref refs/remotes/)" ]; then
                    range="$local_sha --not --remotes"
                else
                    range="$local_sha"
                fi
            else
                range="${remote_sha}..${local_sha}"
            fi

            if ! scan_commit_range "$range"; then
                scan_failed=1
            fi
        done
    fi

    # If invoked directly from terminal or without stdin lines
    if [ "$has_stdin" -eq 0 ]; then
        local upstream
        upstream="$(git -C "$REPO_ROOT" rev-parse --abbrev-ref --symbolic-full-name @{push} 2>/dev/null || \
                   git -C "$REPO_ROOT" rev-parse --abbrev-ref --symbolic-full-name @{u} 2>/dev/null || \
                   git -C "$REPO_ROOT" rev-parse --verify origin/main 2>/dev/null || echo "")"

        local range
        if [ -n "$upstream" ]; then
            range="${upstream}..HEAD"
        elif [ -n "$(git -C "$REPO_ROOT" for-each-ref refs/remotes/)" ]; then
            range="HEAD --not --remotes"
        else
            range="HEAD"
        fi

        # Check if there are any commits to scan
        local commit_count
        commit_count="$(git -C "$REPO_ROOT" rev-list --count $range 2>/dev/null || echo "0")"
        if [ "$commit_count" -eq 0 ]; then
            log_info "No outgoing commits to push. Range: $range"
        else
            log_info "Scanning $commit_count outgoing commit(s) against upstream ($range)..."
            if ! scan_commit_range "$range"; then
                scan_failed=1
            fi
        fi
    fi

    if [ "$scan_failed" -ne 0 ]; then
        log_error "Push rejected due to secret leak or forbidden file detection."
        exit 1
    fi

    log_success "Pre-push scan passed cleanly."
}

install_hooks() {
    log_info "Installing Git hooks..."
    local hooks_dir
    hooks_dir="$(git -C "$REPO_ROOT" rev-parse --git-path hooks)"
    mkdir -p "$hooks_dir"

    # Pre-push hook
    local pre_push_hook="${hooks_dir}/pre-push"
    cat > "$pre_push_hook" << 'EOF'
#!/usr/bin/env bash
# Git pre-push hook for automated secret scanning
set -e

REPO_ROOT="$(git rev-parse --show-toplevel)"
"${REPO_ROOT}/scripts/scan_secrets.sh" push "$@"
EOF
    chmod +x "$pre_push_hook"
    log_success "Installed pre-push hook at $pre_push_hook"

    # Pre-commit hook
    local pre_commit_hook="${hooks_dir}/pre-commit"
    cat > "$pre_commit_hook" << 'EOF'
#!/usr/bin/env bash
# Git pre-commit hook for automated secret scanning
set -e

REPO_ROOT="$(git rev-parse --show-toplevel)"
"${REPO_ROOT}/scripts/scan_secrets.sh" staged "$@"
EOF
    chmod +x "$pre_commit_hook"
    log_success "Installed pre-commit hook at $pre_commit_hook"
}

usage() {
    echo "Usage: $0 {push|staged|dir|history|install-hook}"
    echo ""
    echo "Modes:"
    echo "  push          Scan outgoing commits and check forbidden files (used by pre-push hook)"
    echo "  staged        Scan staged files in index and check forbidden files (used by pre-commit hook)"
    echo "  dir           Scan current directory files for leaks and forbidden paths"
    echo "  history       Scan full Git commit history for leaks"
    echo "  install-hook  Install Git pre-push and pre-commit hooks into .git/hooks"
    exit 1
}

case "${1:-}" in
    push)
        scan_push
        ;;
    staged)
        scan_staged
        ;;
    dir)
        scan_dir
        ;;
    history)
        scan_history
        ;;
    install-hook)
        install_hooks
        ;;
    *)
        usage
        ;;
esac
