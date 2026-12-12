import { invoke } from "@tauri-apps/api/core";

// Hand-written mirrors of the Rust command payloads and career-core models.
export interface AppInfo {
  version: string;
  db_path: string;
  schema_version: number;
}

export interface Position {
  id: string;
  title: string;
  organization: string;
  location: string;
  start_date: string;
  end_date: string | null;
  description: string;
  lang: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface NewPosition {
  title: string;
  organization?: string | null;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  description?: string | null;
  lang?: string | null;
}

export const appInfo = () => invoke<AppInfo>("app_info");
export const listPositions = () => invoke<Position[]>("list_positions");
export const createPosition = (input: NewPosition) =>
  invoke<Position>("create_position", { input });
