import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { JwtWsGuard } from '../auth/guards/jwt-ws.guard';

// ─── Event Name Constants ─────────────────────────────────────────────────────
export const EVENTS = {
  // Server → Client
  WINNER_ANNOUNCED: 'winner:announced',
  NEW_CLAIM: 'claim:new',
  CLAIM_STATUS_UPDATED: 'claim:status-updated',
  PRODUCT_ACTIVATED: 'product:activated',
  PRODUCT_DEACTIVATED: 'product:deactivated',
  PRODUCT_SOLD_OUT: 'product:sold-out',
  SOCIAL_CONNECTED: 'social:connected',
  SOCIAL_DISCONNECTED: 'social:disconnected',
  SOCIAL_RECONNECTING: 'social:reconnecting',
  METRICS_UPDATE: 'metrics:update',

  // Client → Server
  JOIN_VENDOR_ROOM: 'join:vendor',
  JOIN_OVERLAY_ROOM: 'join:overlay',
  LEAVE_ROOM: 'leave:room',
} as const;

@WebSocketGateway({
  namespace: '/',
  cors: { origin: '*', credentials: true },
})
export class EventsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private connectedClients = new Map<string, { type: 'dashboard' | 'overlay'; vendorId?: string }>();

  afterInit(server: Server) {
    this.logger.log('WebSocket Gateway initialized');
  }

  handleConnection(client: Socket) {
    this.logger.debug(`Client connected: ${client.id} from ${client.handshake.address}`);
    this.connectedClients.set(client.id, { type: 'overlay' });
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Client disconnected: ${client.id}`);
    this.connectedClients.delete(client.id);
  }

  // ─── Room Management ─────────────────────────────────────────────────────
  @SubscribeMessage(EVENTS.JOIN_VENDOR_ROOM)
  handleJoinVendorRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { vendorId: string; token?: string },
  ) {
    const room = `vendor:${data.vendorId}`;
    client.join(room);
    this.connectedClients.set(client.id, { type: 'dashboard', vendorId: data.vendorId });
    this.logger.debug(`Client ${client.id} joined vendor room: ${room}`);
    client.emit('room:joined', { room, timestamp: new Date().toISOString() });
  }

  @SubscribeMessage(EVENTS.JOIN_OVERLAY_ROOM)
  handleJoinOverlayRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { vendorId: string },
  ) {
    const room = `overlay:${data.vendorId}`;
    client.join(room);
    this.connectedClients.set(client.id, { type: 'overlay', vendorId: data.vendorId });
    this.logger.debug(`Overlay ${client.id} joined room: ${room}`);
    client.emit('room:joined', { room, timestamp: new Date().toISOString() });
  }

  // ─── Emission Methods (called by services) ───────────────────────────────

  /**
   * Emit to overlay: triggers confetti explosion + winner reveal animation
   * Must arrive in < 150ms from claim detection
   */
  emitWinnerAnnounced(vendorId: string, payload: WinnerAnnouncedPayload) {
    payload.timestamp = new Date().toISOString();
    
    // Emit to overlay room (OBS browser source)
    this.server.to(`overlay:${vendorId}`).emit(EVENTS.WINNER_ANNOUNCED, payload);
    
    // Also emit to vendor dashboard
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.WINNER_ANNOUNCED, payload);
    
    this.logger.log(
      `OVERLAY_EVENT: winner:announced → @${payload.handle} | latency=${payload.latencyMs}ms`,
    );
  }

  /**
   * Emit to dashboard: new claim entry in the claims list
   */
  emitNewClaim(vendorId: string, payload: NewClaimPayload) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.NEW_CLAIM, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }

  emitClaimStatusUpdate(vendorId: string, payload: { claimId: string; status: string }) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.CLAIM_STATUS_UPDATED, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }

  emitProductActivated(vendorId: string, payload: { productId: string; productName: string; stock: number }) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.PRODUCT_ACTIVATED, payload);
    this.server.to(`overlay:${vendorId}`).emit(EVENTS.PRODUCT_ACTIVATED, payload);
  }

  emitProductDeactivated(vendorId: string, payload: { productId: string; productName: string }) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.PRODUCT_DEACTIVATED, payload);
    this.server.to(`overlay:${vendorId}`).emit(EVENTS.PRODUCT_DEACTIVATED, payload);
  }

  emitProductSoldOut(vendorId: string, payload: { productId: string; productName: string }) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.PRODUCT_SOLD_OUT, payload);
    this.server.to(`overlay:${vendorId}`).emit(EVENTS.PRODUCT_SOLD_OUT, payload);
  }

  emitSocialConnected(vendorId: string, payload: { platform: string; roomId?: string }) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.SOCIAL_CONNECTED, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }

  emitSocialDisconnected(vendorId: string, payload: { platform: string; reason?: string }) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.SOCIAL_DISCONNECTED, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }

  emitSocialReconnecting(vendorId: string, payload: { platform: string; attempt: number; nextRetryMs: number }) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.SOCIAL_RECONNECTING, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }

  emitMetricsUpdate(vendorId: string, payload: MetricsPayload) {
    this.server.to(`vendor:${vendorId}`).emit(EVENTS.METRICS_UPDATE, {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }

  getConnectionCount(): number {
    return this.connectedClients.size;
  }

  getVendorConnectionCount(vendorId: string): number {
    const dashboardRoom = this.server.sockets.adapter.rooms.get(`vendor:${vendorId}`);
    const overlayRoom = this.server.sockets.adapter.rooms.get(`overlay:${vendorId}`);
    return (dashboardRoom?.size ?? 0) + (overlayRoom?.size ?? 0);
  }
}

// ─── Payload Types ────────────────────────────────────────────────────────────
interface WinnerAnnouncedPayload {
  claimId: string;
  handle: string;
  displayName?: string;
  productId: string;
  productName: string;
  platform: string;
  latencyMs: number;
  timestamp?: string;
}

interface NewClaimPayload {
  claimId: string;
  handle: string;
  productName: string;
  whatsAppLink: string;
  remainingStock: number;
  timestamp?: string;
}

interface MetricsPayload {
  totalClaims: number;
  successClaims: number;
  avgLatencyMs: number;
  activeSessions: number;
  timestamp?: string;
}
