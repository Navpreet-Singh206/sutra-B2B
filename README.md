# Sutra

Sutra is a mobile-first B2B supply-chain app for suppliers, dealers, retailers,
and delivery drivers. It includes a React/Vite client, an Express API, MongoDB,
Redis-backed reminders, authenticated realtime updates, and an Nginx gateway.

## Requirements

- Docker Desktop with Docker Compose

## Start the stack

From this directory, run:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d
docker compose ps
```

The first build downloads the base images and npm dependencies. Wait until
MongoDB, Redis, the API, the client, and Nginx report `healthy`.

- Open the app at <http://localhost:8080>
- Check API liveness at <http://localhost:8080/api/healthz>
- Check API readiness at <http://localhost:8080/api/readyz>

The compose defaults are for local development only. MongoDB and Redis are
not published on host ports. Do not use this configuration as a production
deployment.

## Configure sign-in

Before using email/password sign-in, set separate random values for
`ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` in `.env`. Generate each
locally with:

```powershell
node -p "require('node:crypto').randomBytes(48).toString('base64url')"
```

Docker Compose reads `.env` from the project root; `.env.example` is only a
template and is not loaded automatically. After setting both secrets, recreate
the API container so it receives the updated environment:

```powershell
docker compose up -d --force-recreate server
```

Do not commit `.env` or share these values in chat. For phone OTP, add
`MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` from your MSG91 account. Phone OTP
routes return a clear service-unavailable response until those settings are
present. Set `COOKIE_SECURE=true` only when serving the app over HTTPS.

## Configure confirmation email

Public registration now requires email confirmation. Set `APP_URL` to the
public app URL and configure SMTP values in `.env`:

```text
APP_URL=http://localhost:8080
EMAIL_FROM=Sutra <no-reply@example.com>
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
```

Use your mail provider's SMTP hostname and credentials. Put credentials only
in `.env`; never commit them. Recreate the API container after changes:

```powershell
docker compose up -d --force-recreate server
```

Registration is rolled back if the confirmation email cannot be sent, so the
user receives a clear SMTP error instead of an account that cannot be confirmed.

## Development with hot reload

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

The client is also available directly at <http://localhost:5173>, and the API
at <http://localhost:3000>. Stop the development stack with `Ctrl+C`; remove
containers with `docker compose down`. To remove local database data as well,
use `docker compose down -v`.

## Health endpoints

`GET /api/healthz` is a liveness check and does not depend on database
availability.

Example:

```http
GET /api/healthz
```

```json
{"status":"ok"}
```

`GET /api/readyz` reports whether MongoDB and Redis are connected. It responds
with HTTP `503` until both dependencies are ready.

```http
GET /api/readyz
```

```json
{
  "status": "ready",
  "dependencies": {
    "mongodb": "connected",
    "redis": "connected"
  }
}
```

## Authentication and business profile API

All examples use the local gateway at `http://localhost:8080`. Access tokens
are short-lived bearer tokens. Refresh tokens are rotated and sent only in an
HTTP-only cookie; keep the cookie when calling `/refresh` and `/logout`.

Public registration creates supplier, dealer, or retailer business profiles,
or a driver account without a business profile. Admin accounts cannot be
chosen through public registration.

### Register

```http
POST /api/auth/register
Content-Type: application/json
```

```json
{
  "fullName": "Asha Sharma",
  "email": "asha@example.com",
  "phone": "+919876543210",
  "password": "replace-with-a-private-password",
  "business": {
    "name": "Market Store",
    "role": "retailer",
    "gstin": "OPTIONALGSTIN",
    "address": {
      "line1": "Main Market",
      "city": "Jammu",
      "state": "Jammu and Kashmir",
      "pincode": "180001"
    },
    "location": { "type": "Point", "coordinates": [74.857, 32.7266] }
  }
}
```

Returns `201` with `{ "emailVerificationRequired": true, "email": "...", "message": "..." }`.
The account is not signed in yet. A confirmation link is sent to the email
address; the user must open it before signing in. Coordinates use GeoJSON
order: longitude, then latitude.

### Confirm email

```http
POST /api/auth/email/confirm
Content-Type: application/json
```

```json
{ "token": "token-from-confirmation-link" }
```

Returns `200` when the email is confirmed. Confirmation links expire after 24
hours.

### Resend confirmation email

```http
POST /api/auth/email/resend
Content-Type: application/json
```

```json
{ "email": "asha@example.com" }
```

Returns `202` with a generic response so account existence is not disclosed.

### Sign in with email and password

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{ "email": "asha@example.com", "password": "your-password" }
```

Returns `200` with `{ "accessToken": "...", "user": { "id": "...", "role": "retailer" } }`
and sets the refresh cookie.

Drivers can create an account without a business profile by sending
`"role": "driver"` and omitting `business` from the registration request.
Suppliers and dealers can then assign a registered driver to a dispatched
shipment.

### Request a phone sign-in code

```http
POST /api/auth/otp/send
Content-Type: application/json
```

```json
{ "phone": "+919876543210" }
```

Returns `202` with
`{ "message": "If an account uses this number, a code has been sent." }`.

### Verify a phone sign-in code

```http
POST /api/auth/otp/verify
Content-Type: application/json
```

```json
{ "phone": "+919876543210", "otp": "123456" }
```

Returns `200` with an access token and user profile and sets the refresh
cookie. A successful code also verifies the account's phone number.

### Refresh a session

```http
POST /api/auth/refresh
```

Send the HTTP-only refresh cookie. Returns `200` with a rotated access token
and user profile, and replaces the refresh cookie.

### Sign out

```http
POST /api/auth/logout
```

Send the refresh cookie. Returns `204` and clears that refresh session.

### Get the signed-in user

```http
GET /api/auth/me
Authorization: Bearer <access-token>
```

Returns `200` with `{ "user": { "id": "...", "email": "asha@example.com", "role": "retailer" } }`.

### Send a phone-verification code

```http
POST /api/auth/phone/otp/send
Authorization: Bearer <access-token>
```

Returns `202` with `{ "message": "A verification code has been sent to your phone." }`.

### Verify the signed-in user's phone

```http
POST /api/auth/phone/otp/verify
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{ "otp": "123456" }
```

Returns `200` with `{ "user": { "phone": "+919876543210", "isPhoneVerified": true } }`.

### Read the signed-in business profile

```http
GET /api/business/me
Authorization: Bearer <access-token>
```

Returns `200` with `{ "business": { "name": "Market Store", "role": "retailer", "location": null } }`.

### Update the signed-in business profile

```http
PATCH /api/business/me
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{ "location": { "type": "Point", "coordinates": [74.857, 32.7266] } }
```

Returns `200` with the updated business profile. Send `location: null` to
remove saved coordinates.

## Products, inventory, and orders

Products can be listed by supplier and dealer businesses; dealers and
retailers can place orders. Product prices are public and in INR. The v1
categories are `groceries` and `household_supplies`; units are `crate`,
`dozen`, and `litre`. Crate and dozen quantities must be whole numbers.

### Browse public products

```http
GET /api/products?category=groceries&search=rice&page=1&limit=50
Authorization: Bearer <access-token>
```

Returns `200` with a page of active products from other businesses:

```json
{
  "products": [
    {
      "id": "PRODUCT_ID",
      "name": "Basmati rice",
      "category": "groceries",
      "unit": "crate",
      "priceInRupees": 1200,
      "stockQuantity": 8,
      "sellerBusiness": { "id": "BUSINESS_ID", "name": "Valley Supplies", "role": "supplier" }
    }
  ],
  "page": 1,
  "limit": 50,
  "total": 1
}
```

### Read your inventory

```http
GET /api/products/mine?lowStockOnly=true
Authorization: Bearer <access-token>
```

Available to suppliers and dealers. Omit `lowStockOnly` to include all
products, including archived ones. The response includes `lowStockCount` and
each product's `isLowStock` flag, based on its own reorder threshold.

### Add a product

```http
POST /api/products
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "name": "Basmati rice",
  "description": "Long-grain rice",
  "category": "groceries",
  "unit": "crate",
  "priceInRupees": 1200,
  "stockQuantity": 8,
  "reorderThreshold": 2
}
```

Returns `201` with `{ "product": { "id": "...", "priceInRupees": 1200, "isLowStock": false } }`.

### Update a product

```http
PATCH /api/products/PRODUCT_ID
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{ "priceInRupees": 1250, "stockQuantity": 6 }
```

Returns `200` with the updated product. A product's unit cannot change while
it has open orders.

### Archive or restore a product

```http
DELETE /api/products/PRODUCT_ID
Authorization: Bearer <access-token>
```

Returns `200` with the archived product. Archiving removes it from the
marketplace without changing earlier orders.

```http
POST /api/products/PRODUCT_ID/restore
Authorization: Bearer <access-token>
```

Returns `200` with the restored product.

### Place an order

```http
POST /api/orders
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "items": [
    { "productId": "PRODUCT_ID", "quantity": 2 },
    { "productId": "ANOTHER_PRODUCT_FROM_THE_SAME_BUSINESS", "quantity": 1 }
  ]
}
```

Only dealers and retailers can buy. Keep each order to products from one
business. Stock is reserved when the order is placed; a failed order returns
the reserved stock. Returns `201` with `{ "order": { "id": "...", "status": "placed", "totalInRupees": 2400 } }`.

### Read your order history

```http
GET /api/orders
Authorization: Bearer <access-token>
```

Returns `200` with `{ "orders": [{ "id": "...", "buyerBusiness": { "name": "Market Store" }, "sellerBusiness": { "name": "Valley Supplies" }, "status": "placed", "items": [], "totalInRupees": 2400 }] }`.
The signed-in business sees orders it bought and orders it is selling.

### Update an order or cancel it

```http
PATCH /api/orders/ORDER_ID/status
Authorization: Bearer <access-token>
Content-Type: application/json
```

The seller advances an order one step at a time:

```json
{ "status": "accepted" }
```

Then `packed`, `dispatched`, and `delivered`. The buyer may send
`{ "status": "cancelled" }` only while the order is still `placed`; reserved
stock is then returned. Returns `200` with the updated order. Invalid steps
return `409` with a helpful message.

## Shipment tracking

Marking an order as on the way creates its shipment. The buyer and seller can
read it; a supplier or dealer can assign a registered driver. Location sharing
requires the driver's sign-in and device permission. Coordinates are kept only
for the latest 100 updates per shipment.

### List deliveries

```http
GET /api/shipments
Authorization: Bearer <access-token>
```

Returns `{ "shipments": [...] }` for the signed-in buyer/seller business or,
for drivers, their assigned deliveries.

### Find drivers and assign one

```http
GET /api/shipments/drivers
Authorization: Bearer <supplier-or-dealer-access-token>
```

Returns `{ "drivers": [{ "id": "...", "fullName": "...", "phone": "..." }] }`.
Assign a driver with:

```http
PATCH /api/shipments/SHIPMENT_ID/driver
Authorization: Bearer <supplier-or-dealer-access-token>
Content-Type: application/json
```

```json
{ "driverId": "DRIVER_USER_ID" }
```

Returns `{ "shipment": { "id": "...", "status": "in_transit", "driver": { "fullName": "..." } } }`.

### Update a driver's location

The driver app sends coordinates in GeoJSON order (longitude, latitude):

```http
PATCH /api/shipments/SHIPMENT_ID/location
Authorization: Bearer <driver-access-token>
Content-Type: application/json
```

```json
{ "location": { "coordinates": [74.857, 32.7266] } }
```

Returns `{ "shipment": { "id": "...", "currentLocation": { "coordinates": [74.857, 32.7266] }, "estimatedArrivalAt": "..." } }`.
The driver page sends this over the authenticated Socket.IO
`shipment:location` event when connected, and falls back to this HTTP route
while offline. `shipment:subscribe` joins a shipment room and
`shipment:updated` streams verified changes to the order parties and assigned
driver. OSRM supplies route and ETA estimates; when unavailable, Sutra displays
a straight-line estimate. A delivery is marked delayed when the estimate is
more than 15 minutes past its original ETA.

## Requests for quotes

Dealers and retailers can post a product requirement. Requests close after
three days. Suppliers and dealers can respond once per request with a product
from their active inventory, a price, and delivery time. A supplier sees only
their own offer; the buyer sees all offers and can accept one to create an
order. Stock is reserved when the buyer accepts, not when a quote is sent.

### Post a request

```http
POST /api/quotes/requests
Authorization: Bearer <dealer-or-retailer-access-token>
Content-Type: application/json
```

```json
{
  "title": "Basmati rice",
  "description": "Long grain, sealed bags",
  "category": "groceries",
  "unit": "crate",
  "quantity": 3,
  "requiredBy": "2026-06-30T18:29:59.000Z"
}
```

Returns `201` with `{ "request": { "id": "...", "status": "open", "expiresAt": "..." } }`.

### Find requests and send an offer

```http
GET /api/quotes/requests/marketplace
Authorization: Bearer <supplier-or-dealer-access-token>
```

Returns open requests and only the signed-in supplier's own offer status.
Send an offer with a matching active catalog product:

```http
POST /api/quotes/requests/REQUEST_ID/quotes
Authorization: Bearer <supplier-or-dealer-access-token>
Content-Type: application/json
```

```json
{
  "productId": "PRODUCT_ID",
  "unitPriceInRupees": 1180,
  "deliveryDays": 2,
  "message": "Available for delivery this week"
}
```

Returns `201` with `{ "quote": { "id": "...", "unitPriceInRupees": 1180, "deliveryDays": 2 } }`.

### Compare offers and accept one

```http
GET /api/quotes/requests/mine
Authorization: Bearer <dealer-or-retailer-access-token>
```

Load offers for a request with
`GET /api/quotes/requests/REQUEST_ID/quotes`. The buyer receives offers sorted
by price and delivery time. Accept one with:

```http
POST /api/quotes/requests/REQUEST_ID/quotes/QUOTE_ID/accept
Authorization: Bearer <dealer-or-retailer-access-token>
Content-Type: application/json
```

```json
{}
```

Returns `200` with the accepted request and the created order. Quotes from
other suppliers are not exposed to suppliers.

## Chat, notifications, payments, and invoices

### Read and send order messages

```http
GET /api/chat/orders/ORDER_ID/messages
Authorization: Bearer <access-token>
```

Returns `{ "messages": [{ "id": "...", "sender": { "fullName": "Asha Sharma" }, "text": "Ready to dispatch" }] }`.
Send a message with:

```http
POST /api/chat/orders/ORDER_ID/messages
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{ "text": "Please call before delivery." }
```

Returns `201` with `{ "message": { "id": "...", "text": "Please call before delivery." } }`.
Only the two businesses on the order can read or send messages. The
authenticated Socket.IO `chat:subscribe` and `chat:send` events provide live
updates; HTTP remains available when the connection is unavailable.

### Read and mark notifications

```http
GET /api/notifications
Authorization: Bearer <access-token>
```

Returns `{ "notifications": [], "unreadCount": 0 }`. Mark one read with:

```http
PATCH /api/notifications/NOTIFICATION_ID/read
Authorization: Bearer <access-token>
```

Returns `200` with `{ "notification": { "id": "...", "readAt": "..." } }`.
Business notifications update live over Socket.IO and are also refreshed
periodically by the client.

### Read the payment ledger

```http
GET /api/payments
Authorization: Bearer <access-token>
```

Returns `{ "entries": [{ "orderId": "...", "direction": "you_owe", "charge": { "outstandingInRupees": 1200 }, "payments": [] }] }`.
Payments are manual records only; Sutra does not transfer or verify money.
The buyer can report a payment after the seller accepts the order:

```http
POST /api/payments/orders/ORDER_ID
Authorization: Bearer <buyer-access-token>
Content-Type: application/json
```

```json
{ "amountInRupees": 500, "method": "upi", "note": "UPI reference, if available" }
```

Returns `201` with `{ "payment": { "id": "...", "amountInRupees": 500, "status": "submitted" } }`.
The seller confirms the report with:

```http
PATCH /api/payments/PAYMENT_ID/receive
Authorization: Bearer <seller-access-token>
```

Returns `200` with `{ "payment": { "id": "...", "status": "received", "receivedAt": "..." } }`.
Confirmation is a business-reported ledger update, not a bank verification.

### Download an order invoice

```http
GET /api/invoices/ORDER_ID
Authorization: Bearer <access-token>
```

Returns a PDF attachment containing the order, seller/buyer details, supplied
GSTIN values, and totals. Sutra does not calculate GST, HSN, or tax rates.
The seller must confirm applicable tax components before treating it as a
tax invoice.

## Reviews, disputes, and business trust

### View a business reputation

```http
GET /api/business/BUSINESS_ID/reputation
Authorization: Bearer <business-access-token>
```

Returns a trust score, its components, review summary, recent reviews, and
reported dispute counts. Scores are withheld until there are at least three
delivered orders. The documented starting weights are 50% on-time delivery,
30% confirmed payment completion, and 20% dispute-free completed orders;
available components are normalized when a business has no data for a
component. On-time delivery allows a 15-minute grace period. Payment
completion uses seller-confirmed payment records against delivered buyer
orders. A recorded dispute is an allegation, not an adjudicated finding, and
the score is not a guarantee of future performance.

### Leave feedback after delivery

```http
POST /api/orders/ORDER_ID/reviews
Authorization: Bearer <business-access-token>
Content-Type: application/json
```

```json
{ "rating": 5, "comment": "Clear updates and careful delivery." }
```

Returns `201` with `{ "review": { "id": "...", "rating": 5, "comment": "Clear updates and careful delivery." } }`.
Each side of a delivered order can leave one rating for the other business.
Business reputation responses include the average and recent feedback.

### Report or resolve an order issue

```http
POST /api/orders/ORDER_ID/disputes
Authorization: Bearer <business-access-token>
Content-Type: application/json
```

```json
{ "reason": "Two cases arrived damaged and need review." }
```

Returns `201` with `{ "dispute": { "id": "...", "status": "open", "reason": "..." } }`.
Only one dispute can be recorded per order. The reported business can resolve
it with:

```http
PATCH /api/orders/ORDER_ID/disputes/resolve
Authorization: Bearer <reported-business-access-token>
Content-Type: application/json
```

```json
{ "resolution": "Replacement cases delivered on the agreed date." }
```

Returns `200` with `{ "dispute": { "id": "...", "status": "resolved", "resolution": "..." } }`.
Sutra records the parties' statements and resolution; it does not arbitrate
the dispute.

## Offline use and reminders

Sutra can be installed from a supported mobile browser as a Progressive Web
App. Its service worker caches the app shell and static assets only; it never
caches authenticated API responses or chat data. Previously loaded screens
remain available in the current session when offline, while actions that need
the server show a connection error.

BullMQ runs a daily reminder job using Redis. It sends low-stock reminders
and payment reminders for balances that have been due for at least 14 days.
The job deduplicates reminders by business record and calendar day.

## Local checks

Run the API tests and client production build from the Sutra directory:

```powershell
Push-Location .\server
npm test
Pop-Location
Push-Location .\client
npm run build
Pop-Location
```

The development override enables hot reload. The default Compose file builds
production images and places Nginx in front of the client and API.

## Production deployment

The production override enables MongoDB authentication, Redis authentication,
HTTPS-only refresh cookies, and TLS at Nginx. Prepare `.env` with unique
`ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `REDIS_PASSWORD`,
`MONGO_ROOT_USERNAME`, and `MONGO_ROOT_PASSWORD` values. Set `MONGO_URI` to
the authenticated MongoDB URI for the `sutra` database; URL-encode special
characters in credentials. Configure `MSG91_AUTH_KEY` and
`MSG91_TEMPLATE_ID` only if phone OTP is enabled. Never commit `.env` or
certificates.

Place a TLS certificate and private key at `nginx/certs/tls.crt` and
`nginx/certs/tls.key`, then start the production stack:

```powershell
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
```

Port 80 redirects to HTTPS on port 443. Use a managed secrets store and
automated certificate renewal for a real deployment; the local Compose
configuration is a starting point, not a substitute for an operational
security review.
