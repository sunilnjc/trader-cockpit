import type { ConnectionPreview, ExchangeAdapter } from "../../integrations/exchange-adapter";
import type { Connection } from "../../domain/types";
import type { Repository } from "../../repositories/repository";
import { AppError, notFound } from "../../shared/errors";

export class ConnectionsService {
  constructor(private readonly repository: Repository, private readonly adapter: ExchangeAdapter) {}

  preview(walletAddress: string): Promise<ConnectionPreview> { return this.adapter.preview(walletAddress.toLowerCase()); }
  list(userId: string): Promise<Connection[]> { return this.repository.listConnections(userId); }
  async get(userId: string, connectionId: string): Promise<Connection> { const value = await this.repository.getConnection(userId, connectionId); if (!value) throw notFound("connection"); return value; }
  async create(userId: string, walletAddress: string, label?: string): Promise<Connection> {
    const normalized = walletAddress.toLowerCase();
    if (await this.repository.findConnectionByWallet(userId, normalized)) throw new AppError(409, "CONNECTION_EXISTS", "This wallet is already connected.");
    return this.repository.createConnection({ userId, walletAddress: normalized, label: label?.trim() || "Hyperliquid wallet" });
  }
  async rename(userId: string, connectionId: string, label: string): Promise<Connection> { const value = await this.repository.updateConnection(userId, connectionId, { label: label.trim() }); if (!value) throw notFound("connection"); return value; }
  async remove(userId: string, connectionId: string): Promise<void> { if (!await this.repository.deleteConnection(userId, connectionId)) throw notFound("connection"); }
}
