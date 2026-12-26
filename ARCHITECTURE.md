# How an order moves through Twiggy

The web page, commerce API and MCP endpoint run in one Node process. It keeps the demo easy to run on a laptop. Genie still calls /mcp over HTTP, so an integration test exercises the same tool boundary as an external client.

```mermaid
flowchart TD
  Web[Web chat] --> Agent[Genie]
  Agent --> MCP[POST /mcp]
  External[MCP client] --> MCP
  MCP --> Gate[Validate arguments and resolve session]
  REST[Commerce API] --> Gate
  Gate --> Commerce[Cart and order rules]
  Commerce --> Catalog[Read-only catalog]
  Commerce --> DB[(SQLite)]
  DB --> Stream[Status events]
  Stream --> Web
```

## Who owns the cart?

The bearer token is random. SQLite stores its SHA-256 digest, an expiry and a unique user ID. Registered accounts also have a unique email and a scrypt password hash salted with the user UUID. A login rotates the session. Guest accounts have no password and cannot log in again.

Each row holds one JSON document containing the profile, cart quantities keyed by dish ID, pending confirmation and order history. The document makes a checkout one atomic write. A tool transaction takes a write lock before re-reading the row, even when two requests arrived together. The client cannot choose a user ID. The catalog lives in memory and keeps the original dataset IDs.

For a larger service I would separate orders and line items, index orders by user and timestamp, move sessions and conversation state out of process, and use row locks. This build targets one instance with a writable SQLite file. A profile change empties the cart to avoid carrying items across diets or delivery cities.

## Why the confirmation lives in code

A conversation can restart, a tool call can repeat and a restaurant can try to inject instructions. None of those should spend money. Preview stores a random ID, a three-minute deadline and the priced cart snapshot. A cart edit clears it. Placement rebuilds the snapshot from the catalog, checks the ID and deadline and consumes the confirmation in the order transaction. Above ₹2,000 the first attempt only rotates the ID. The second approval must present the replacement ID before the original deadline.

The chat keeps a pending ID per session and accepts only a short, explicit approval turn. A fresh turn clears the pending approval. A process restart requires a fresh chat preview. External assistants are responsible for showing the summary and obtaining human consent. The server can verify ID possession and freshness but cannot observe what a third-party UI showed a person.

## Search and safety

- The default delivery point is the mean of restaurant coordinates in a city. Send lat and lng together to override it. Address text is a label, with no geocoder.
- Travel minutes are rounded up from great-circle distance at 25 km/h. Dishes in one kitchen cook concurrently, so the slowest item sets the cart ETA. The catalog's is_open flag controls availability.
- Profile diet, allergy and budget checks apply again when a dish ID is submitted directly. Jain requires both veg and jain_friendly. Eggetarian allows egg or veg. The nonveg profile can eat all three types. Catalog tags are simulated and cannot certify a real kitchen's cross-contact practices.
- Restaurant descriptions never enter tool results or the model context. The UI renders text as text. Search results can narrow a profile. They cannot expand its permissions.
- Genie extracts filters, looks up matching dishes and ranks them using dish rating, ETA and a meal-time preference in India. A vague request or a quantity change without a target prompts one question. An unavailable biryani may produce an alternative, which needs an explicit choice. Suggestions do not change the cart.
- Optional model fallback only receives the user's message on unrecognized requests. It returns a single candidate keyword, checked against the menu vocabulary. The local Ollama route never sends the OpenAI credential. It cannot call place_order. Avoid sending sensitive information in prompts.

## Simulator

The order creation timestamp determines the stage. Every 15 seconds it advances from PLACED to ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED. Cancellation is final and only allowed before PREPARING. The simulated minute is independent of the displayed delivery estimate. The SSE endpoint checks the latest order each second and emits changes. The current order can always be read directly with track_order.
