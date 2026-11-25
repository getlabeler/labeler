import React from 'react';

export interface HostAccessBannerProps {
  /** Called when the user clicks "Grant access". Request the permission directly in it. */
  onGrantAccess: () => void;
}

/**
 * Shows when Labeler has no access to websites (the user declined or revoked the
 * `<all_urls>` host permission, possible in Firefox 127+). Without that access no
 * indicator shows. Pure: the consumer decides when it shows.
 */
export const HostAccessBanner: React.FC<HostAccessBannerProps> = ({ onGrantAccess }) => (
  <div className="host-access-banner" role="alert" data-testid="banner-host-access">
    <p className="host-access-banner__text">
      Labeler cannot show indicators because it has no access to websites.
    </p>
    <button
      type="button"
      className="host-access-banner__button"
      onClick={onGrantAccess}
      data-testid="btn-grant-host-access"
    >
      Grant access
    </button>
  </div>
);
