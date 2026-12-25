import axios from 'axios';
import { OauthProvider, oauthProviders } from './index';
import { env } from '@/utils/env';

if(!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REDIRECT_URI){
  console.log('Google OAuth configuration is missing. Please set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI in your environment variables.');
}

const config = {
  client_id: env.GOOGLE_CLIENT_ID!,
  client_secret: env.GOOGLE_CLIENT_SECRET!,
  redirect_uri: env.GOOGLE_REDIRECT_URI!,
  scope: ['openid', 'email', 'profile'],
  authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth',
  token_url: 'https://oauth2.googleapis.com/token',
  userinfo_url: 'https://openidconnect.googleapis.com/v1/userinfo',
};

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string; // Sometimes not present
  scope: string;
  token_type: string; // Usually 'Bearer'
  id_token: string;
}

export const googleProvider: OauthProvider = {
  name: "google",
  config,
  getAuthUrl() {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: config.client_id,
      redirect_uri: config.redirect_uri,
      scope: config.scope.join(' '),
      access_type: 'offline',
      prompt: 'consent',
    });
    return `${config.authorize_url}?${params.toString()}`;
  },

  async getTokens(code: string) {
    const params = new URLSearchParams({
      code,
      client_id: config.client_id,
      client_secret: config.client_secret,
      redirect_uri: config.redirect_uri,
      grant_type: 'authorization_code',
    });
    const res = await axios.post<GoogleTokenResponse>(config.token_url, params.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    return {
      access_token: res.data.access_token,
      refresh_token: res.data.refresh_token,
      id_token: res.data.id_token,
      token_type: res.data.token_type,
      expires_in: res.data.expires_in,
      raw: res.data,
    };
  },

  async getUserInfo(tokens) {
    const res = await axios.get(config.userinfo_url, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
     return {
      id: res.data.sub,
      email: res.data.email,
      name: res.data.name,
      avatar: res.data.picture,
      provider: 'google',
      raw: res.data,
    };
  },
};
