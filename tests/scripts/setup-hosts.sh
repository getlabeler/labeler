#!/usr/bin/env bash
set -e

HOSTS_FILE="/etc/hosts"
START_MARKER="### BEGIN LABELER FAKE DOMAINS ###"
END_MARKER="### END LABELER FAKE DOMAINS ###"

DOMAINS_BLOCK="${START_MARKER}
127.0.0.1 labeler.test
127.0.0.1 app.labeler.test
127.0.0.1 mpa.labeler.test
127.0.0.1 spa.labeler.test
127.0.0.1 portal.labeler.test
127.0.0.1 state.labeler.test
127.0.0.1 mutator.labeler.test
127.0.0.1 stress.labeler.test
127.0.0.1 console.labeler.test
127.0.0.1 prod.acme.test
127.0.0.1 staging.acme.test
${END_MARKER}"

has_sudo() {
  if [ "$EUID" -eq 0 ]; then
    return 0
  elif command -v sudo >/dev/null 2>&1; then
    return 0
  else
    return 1
  fi
}

run_as_root() {
  if [ "$EUID" -eq 0 ]; then
    "$@"
  else
    sudo "$@"
  fi
}

check_hosts() {
  echo "Checking ${HOSTS_FILE} for Labeler fake domains..."
  if grep -qF "${START_MARKER}" "${HOSTS_FILE}"; then
    echo "✓ Managed block found in ${HOSTS_FILE}."
    echo ""
    echo "Testing resolution:"
    for domain in app.labeler.test spa.labeler.test prod.acme.test; do
      ip=$(getent hosts "$domain" | awk '{print $1}')
      if [ -n "$ip" ]; then
        echo "  ✓ $domain -> $ip"
      else
        echo "  ✗ $domain failed to resolve"
      fi
    done
    return 0
  else
    echo "✗ Labeler fake domains are NOT installed in ${HOSTS_FILE}."
    return 1
  fi
}

remove_hosts() {
  if ! grep -qF "${START_MARKER}" "${HOSTS_FILE}"; then
    echo "No Labeler domain block found in ${HOSTS_FILE}. Nothing to remove."
    return 0
  fi

  echo "Removing Labeler fake domains from ${HOSTS_FILE}..."
  TMP_FILE=$(mktemp)
  sed "/${START_MARKER}/,/${END_MARKER}/d" "${HOSTS_FILE}" > "${TMP_FILE}"
  run_as_root cp "${TMP_FILE}" "${HOSTS_FILE}"
  rm -f "${TMP_FILE}"
  echo "✓ Successfully removed Labeler fake domains from ${HOSTS_FILE}."
}

add_hosts() {
  if grep -qF "${START_MARKER}" "${HOSTS_FILE}"; then
    echo "Labeler domain block already exists in ${HOSTS_FILE}. Updating..."
    remove_hosts
  fi

  echo "Adding Labeler fake domains to ${HOSTS_FILE}..."
  TMP_FILE=$(mktemp)
  cat "${HOSTS_FILE}" > "${TMP_FILE}"
  echo "" >> "${TMP_FILE}"
  echo "${DOMAINS_BLOCK}" >> "${TMP_FILE}"
  run_as_root cp "${TMP_FILE}" "${HOSTS_FILE}"
  rm -f "${TMP_FILE}"

  echo "✓ Successfully added Labeler fake domains to ${HOSTS_FILE}."
  echo ""
  check_hosts
}

case "$1" in
  --check|check)
    check_hosts
    ;;
  --remove|remove|clean)
    remove_hosts
    ;;
  *)
    add_hosts
    ;;
esac
