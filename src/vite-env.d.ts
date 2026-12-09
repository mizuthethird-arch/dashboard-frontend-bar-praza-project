interface ImportMetaEnv {
  /** Google's OIDC authorization endpoint. The Google button shows only with VITE_GOOGLE_CLIENT_ID too. */
  readonly VITE_GOOGLE_AUTHORIZE_URL?: string
  readonly VITE_GOOGLE_CLIENT_ID?: string
  /** The public site, for the links from the panel to published content. */
  readonly VITE_PUBLIC_SITE_URL?: string
}
