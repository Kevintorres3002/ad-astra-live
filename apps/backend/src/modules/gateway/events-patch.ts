// Patch: add emitProductDeactivated to EventsGateway
// Add this method to events.gateway.ts alongside the others:

/*
  emitProductDeactivated(vendorId: string, payload: { productId: string; productName: string }) {
    this.server.to(`vendor:${vendorId}`).emit('product:deactivated', payload);
    this.server.to(`overlay:${vendorId}`).emit('product:deactivated', payload);
  }
*/

// This file documents the addition needed.
// The full events.gateway.ts already handles all other events.
export {};
