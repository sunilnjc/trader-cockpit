import type { SourceAccountState, SourceFill, SourceFunding } from "../domain/types";

export interface HistoryWindow {
  walletAddress: string;
  fromMs: number;
  toMs: number;
}

export interface SourcePage<T> {
  items: T[];
  coverageLimited: boolean;
}

export interface ConnectionPreview {
  walletAddress: string;
  accountValue: string;
  openPositionCount: number;
  mostRecentActivityAt: string | null;
}

export interface ExchangeAdapter {
  preview(walletAddress: string): Promise<ConnectionPreview>;
  fetchFills(input: HistoryWindow): Promise<SourcePage<SourceFill>>;
  fetchFunding(input: HistoryWindow): Promise<SourcePage<SourceFunding>>;
  fetchAccountState(walletAddress: string): Promise<SourceAccountState>;
}
