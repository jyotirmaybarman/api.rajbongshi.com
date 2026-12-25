import { googleProvider } from "./google.provider";

export interface OauthProviderConfig {
  client_id: string;
  client_secret: string;
  redirect_uri: string;
  scope: string[];
  authorize_url: string;
  token_url: string;
  userinfo_url: string;
}

export interface AppOauthTokenResponse {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type: string;
  expires_in: number;
  raw?: any; // (optional) preserve provider-specific info if needed
}

export interface AppOauthUserInfo {
  id: string;           // Provider's user/sub/ID
  email?: string;
  name?: string;
  avatar?: string;
  provider: string;
  raw?: any; // (optional) original provider response for advanced use
}


export interface OauthProvider {
  name: string;
  config: OauthProviderConfig;
  getAuthUrl(): string;
  getTokens(code: string): Promise<AppOauthTokenResponse>; // Use normalized type
  getUserInfo(tokens: AppOauthTokenResponse): Promise<AppOauthUserInfo>;
}


// Registry for all available providers
export const oauthProviders: Record<string, OauthProvider> = {
  google: googleProvider,
};
