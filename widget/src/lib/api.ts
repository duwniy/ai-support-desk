export type TokenProvider = () => string | null;
export type TokenRefreshRequester = () => Promise<string | null>;

export class ApiClient {
  private getToken: TokenProvider;
  private requestRefresh: TokenRefreshRequester;

  constructor(getToken: TokenProvider, requestRefresh: TokenRefreshRequester) {
    this.getToken = getToken;
    this.requestRefresh = requestRefresh;
  }

  async fetchWithAuth(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const token = this.getToken();
    const headers = new Headers(init.headers);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    let response = await fetch(input, { ...init, headers });
    if (response.status === 401) {
      const freshToken = await this.requestRefresh();
      if (freshToken) {
        const retryHeaders = new Headers(init.headers);
        retryHeaders.set('Authorization', `Bearer ${freshToken}`);
        response = await fetch(input, { ...init, headers: retryHeaders });
      }
    }
    return response;
  }
}
