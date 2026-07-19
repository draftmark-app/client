import {
  request,
  DraftmarkApiError,
  type ApiResponse,
  type FetchLike,
  type RequestAuth,
  type RequestOptions,
} from "./http.js";
import type {
  Comment,
  CommentStatus,
  CreateCommentInput,
  CreateDocInput,
  CreateDocResult,
  CreateReviewInput,
  Doc,
  Reaction,
  ReactionEmoji,
  Review,
  UpdateDocInput,
  UpdateDocResult,
} from "./types.js";

const DEFAULT_BASE_URL = "https://draftmark.app/api/v1";

export interface DraftmarkClientOptions extends RequestAuth {
  /** API base including the version prefix. Defaults to https://draftmark.app/api/v1 */
  baseUrl?: string;
  /** Inject a fetch implementation (tests, or non-global-fetch runtimes). Defaults to global fetch. */
  fetch?: FetchLike;
}

/**
 * Typed client over the Draftmark v1 API. Holds default auth (an account
 * `acct_` key covers the full lifecycle for docs it creates — spec §14.1) that
 * each call can override. Methods return the parsed body and throw
 * DraftmarkApiError on failure; use `request()` from ./http for result-style
 * handling instead.
 */
export class DraftmarkClient {
  readonly baseUrl: string;
  private readonly defaultAuth: RequestAuth;
  private readonly fetchImpl: FetchLike;

  constructor(opts: DraftmarkClientOptions = {}) {
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.defaultAuth = { apiKey: opts.apiKey, magicToken: opts.magicToken };
    // Bind so a destructured/global fetch keeps its correct `this`.
    const f = opts.fetch ?? (globalThis.fetch as FetchLike | undefined);
    if (!f) {
      throw new Error(
        "No fetch implementation available. Pass `fetch` in DraftmarkClientOptions (Node <18 or a runtime without global fetch)."
      );
    }
    this.fetchImpl = f;
  }

  /** Site origin derived from the API base (strips the /api/v1 suffix). */
  get siteOrigin(): string {
    try {
      const u = new URL(this.baseUrl);
      return `${u.protocol}//${u.host}`;
    } catch {
      return "https://draftmark.app";
    }
  }

  /** Low-level request with default auth merged in. Non-throwing. */
  async raw<T = unknown>(path: string, opts: RequestOptions = {}): Promise<ApiResponse<T>> {
    return request<T>(this.fetchImpl, this.baseUrl, path, {
      ...opts,
      apiKey: opts.apiKey ?? this.defaultAuth.apiKey,
      magicToken: opts.magicToken ?? this.defaultAuth.magicToken,
    });
  }

  private async call<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const res = await this.raw<T>(path, opts);
    if (!res.ok) {
      throw new DraftmarkApiError(res.data as never, res.status);
    }
    return res.data;
  }

  // --- Docs ---------------------------------------------------------------

  createDoc(input: CreateDocInput, auth?: RequestAuth): Promise<CreateDocResult> {
    return this.call<CreateDocResult>("/docs", { method: "POST", body: input, ...auth });
  }

  getDoc(slug: string, auth?: RequestAuth): Promise<Doc> {
    return this.call<Doc>(`/docs/${slug}`, { ...auth });
  }

  /** Raw markdown via ?format=raw. Returns the document body as text. */
  async getDocRaw(slug: string, auth?: RequestAuth): Promise<string> {
    const res = await this.raw<string>(`/docs/${slug}`, { params: { format: "raw" }, ...auth });
    if (!res.ok) throw new DraftmarkApiError(res.data as never, res.status);
    return res.data;
  }

  updateDoc(slug: string, input: UpdateDocInput, auth?: RequestAuth): Promise<UpdateDocResult> {
    return this.call<UpdateDocResult>(`/docs/${slug}`, { method: "PATCH", body: input, ...auth });
  }

  deleteDoc(slug: string, auth?: RequestAuth): Promise<{ deleted: boolean }> {
    return this.call<{ deleted: boolean }>(`/docs/${slug}`, { method: "DELETE", ...auth });
  }

  // --- Comments -----------------------------------------------------------

  async listComments(
    slug: string,
    opts: { status?: CommentStatus } = {},
    auth?: RequestAuth
  ): Promise<Comment[]> {
    const res = await this.call<{ comments: Comment[] }>(`/docs/${slug}/comments`, {
      params: { status: opts.status },
      ...auth,
    });
    return res.comments;
  }

  createComment(slug: string, input: CreateCommentInput, auth?: RequestAuth): Promise<Comment> {
    return this.call<Comment>(`/docs/${slug}/comments`, { method: "POST", body: input, ...auth });
  }

  /** Resolve / dismiss / reopen a comment (owner auth). */
  setCommentStatus(
    slug: string,
    commentId: string,
    status: CommentStatus,
    auth?: RequestAuth
  ): Promise<Comment> {
    return this.call<Comment>(`/docs/${slug}/comments/${commentId}`, {
      method: "PATCH",
      body: { status },
      ...auth,
    });
  }

  // --- Reviews & reactions ------------------------------------------------

  async listReviews(slug: string, auth?: RequestAuth): Promise<Review[]> {
    const res = await this.call<{ reviews: Review[] }>(`/docs/${slug}/reviews`, { ...auth });
    return res.reviews;
  }

  createReview(slug: string, input: CreateReviewInput = {}, auth?: RequestAuth): Promise<Review> {
    return this.call<Review>(`/docs/${slug}/reviews`, { method: "POST", body: input, ...auth });
  }

  addReaction(slug: string, emoji: ReactionEmoji, auth?: RequestAuth): Promise<Reaction> {
    return this.call<Reaction>(`/docs/${slug}/reactions`, {
      method: "POST",
      body: { emoji },
      ...auth,
    });
  }
}
