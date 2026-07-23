// Types mirror the Draftmark v1 API responses verified against the route
// handlers in the main repo (src/app/api/v1/docs/**). Field names are the
// wire (snake_case) names the API actually returns.

export type Visibility = "public" | "private";
export type DocStatus = "open" | "review_closed";
export type AuthorType = "human" | "agent";
export type CommentStatus = "open" | "resolved" | "dismissed";
export type AnchorType = "line" | "selection";
export type ReactionEmoji = "thumbs_up" | "check" | "thinking" | "cross";

// --- Docs -----------------------------------------------------------------

export interface CreateDocInput {
  content: string;
  visibility?: Visibility;
  title?: string;
  version_note?: string;
  expected_reviews?: number | null;
  review_deadline?: string | null; // ISO 8601
  meta?: Record<string, unknown>;
}

/** POST /docs response — secrets are returned once, at creation. */
export interface CreateDocResult {
  slug: string;
  url: string;
  magic_token: string;
  api_key: string;
  share_token?: string;
  share_url?: string;
}

export interface DocReviewSummary {
  reviewer_name: string;
  reviewed_at: string;
}

/** GET /docs/:slug. Owner-only fields are present only with owner auth. */
export interface Doc {
  slug: string;
  title: string | null;
  content: string;
  visibility: Visibility;
  status: DocStatus;
  expected_reviews: number | null;
  review_deadline: string | null;
  review_complete: boolean;
  review_expired: boolean;
  accepting_feedback: boolean;
  reactions_count: Record<string, number>;
  comments_count: number;
  reviews_count: number;
  reviews: DocReviewSummary[];
  created_at: string;
  updated_at: string;
  // Owner-only (magic token or account owner):
  views_count?: number;
  meta?: unknown;
  share_token?: string;
  share_url?: string;
}

export interface UpdateDocInput {
  content?: string;
  title?: string;
  visibility?: Visibility;
  version_note?: string;
  status?: DocStatus;
  expected_reviews?: number | null;
  review_deadline?: string | null;
}

/** PATCH /docs/:slug response. Note: no version number is returned (see spec §14.4). */
export interface UpdateDocResult {
  slug: string;
  title: string | null;
  content: string;
  visibility: Visibility;
  status: DocStatus;
  expected_reviews: number | null;
  review_deadline: string | null;
  updated_at: string;
  share_token?: string;
  share_url?: string;
}

// --- Comments -------------------------------------------------------------

export interface Comment {
  id: string;
  body: string;
  author: string;
  author_type: AuthorType;
  anchor_type: AnchorType | null;
  anchor_ref: number | null;
  anchor_text: string | null;
  doc_version: number | null;
  status: CommentStatus;
  cross_ref_slug: string | null;
  cross_ref_line: number | null;
  parent_id: string | null;
  /** Present on GET list: server-derived "this is your comment" flag. */
  mine?: boolean;
  /** Present on POST create when a notify_email was supplied. */
  notify_pending?: boolean;
  created_at: string;
}

export interface CreateCommentInput {
  body: string;
  author?: string;
  author_type?: AuthorType;
  anchor_type?: AnchorType;
  anchor_ref?: number;
  /** Anchored line/selection text — populate this so comments survive drift (spec §6). */
  anchor_text?: string;
  cross_ref_slug?: string;
  cross_ref_line?: number;
  parent_id?: string;
  notify_email?: string;
}

// --- Reviews & reactions --------------------------------------------------
// Both derive the dedup identity server-side, so the client never sends one.

export interface Review {
  id: string;
  reviewer_name: string;
  reviewer_type: AuthorType;
  /** Present on GET list: server-derived "this is your review" flag. */
  mine?: boolean;
  created_at: string;
}

export interface CreateReviewInput {
  reviewer_name?: string;
  reviewer_type?: AuthorType;
}

export interface Reaction {
  id: string;
  emoji: ReactionEmoji;
  created_at: string;
}
