const invoiceService = require("../services/invoice.service");

async function downloadInvoice(request, response) {
  const invoice = await invoiceService.buildInvoice(
    request.auth.userId,
    request.validatedParams.orderId
  );
  response
    .status(200)
    .type("application/pdf")
    .attachment(invoice.filename)
    .send(invoice.buffer);
}

module.exports = { downloadInvoice };
