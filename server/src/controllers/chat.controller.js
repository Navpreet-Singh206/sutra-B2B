const chatService = require("../services/chat.service");

async function listMessages(request, response) {
  const messages = await chatService.listOrderMessages(
    request.auth.userId,
    request.validatedParams.orderId
  );
  response.status(200).json({ messages });
}

async function sendMessage(request, response) {
  const message = await chatService.sendOrderMessage(
    request.auth.userId,
    request.validatedParams.orderId,
    request.validatedBody.text
  );
  response.status(201).json({ message });
}

module.exports = { listMessages, sendMessage };
