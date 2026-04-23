export const initSocketHandlers = (io) => {
  io.on("connection", (socket) => {
    console.log(`User connected: ${socket.user.name} (${socket.role}) - Socket ID: ${socket.id}`);

    /**
     * Join a specific bid chat room
     */
    socket.on("join_bid_chat", (bidId) => {
      // In production, you might want to verify bid ownership here again 
      // but for now, we'll rely on the client joining based on bid access
      socket.join(bidId);
      console.log(`User ${socket.user.name} joined room: ${bidId}`);
    });

    /**
     * Typing indicator (Optional UX)
     */
    socket.on("typing", ({ bidId, isTyping }) => {
      socket.to(bidId).emit("user_typing", {
        userId: socket.user._id,
        name: socket.user.name,
        isTyping
      });
    });

    socket.on("disconnect", () => {
      console.log(`User disconnected: ${socket.user.name}`);
    });
  });
};
