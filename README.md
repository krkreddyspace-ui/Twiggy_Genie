# Twiggy Genie

[![Checks](https://github.com/krkreddyspace-ui/Twiggy_Genie/actions/workflows/check.yml/badge.svg)](https://github.com/krkreddyspace-ui/Twiggy_Genie/actions/workflows/check.yml)

Order from a simulated food catalog through a web chat or any Streamable HTTP MCP client that supports bearer tokens. The same eight tools serve both routes. The India AI Open v1 dataset includes 120 restaurants, 3,000 dishes and 40 sample requests across six cities.

**[Open the live demo](https://twiggy-genie-rya7.onrender.com)** · [Judge walkthrough](WALKTHROUGH.md) · [Deployment health](https://twiggy-genie-rya7.onrender.com/health)

Public MCP endpoint — `https://twiggy-genie-rya7.onrender.com/mcp`. The first request can take a moment on the free instance. Use sample details.

## Run it

Use Node.js 24.14 or newer. The server uses built-in HTTP, crypto and SQLite modules. The first run creates a local database. No package install or API key is needed for the app or intent suite.

```sh
git clone https://github.com/krkreddyspace-ui/Twiggy_Genie.git
cd Twiggy_Genie
npm start
```

Open [localhost:3000](http://localhost:3000), click **Sign in**, and choose **Try as guest** or create an account. Use fictional delivery details. No payment or real delivery occurs.

Try a Bengaluru vegetarian profile with peanut excluded and a ₹1,000 budget.

1. Ask “Order something spicy”.
2. Say “Make it two”, then “Swap it for something less spicy”.
3. Check the new total. Reply “yes” to place it or “no” to pause.
4. Watch the status change or type “cancel order” before preparation starts.
5. After a successful single-dish order, ask for “my usual” to preview it again.

For a high-value demo, set the budget to ₹5,000 and add seven units of D0001 through MCP. Review in chat and say yes twice. A lower profile budget is a hard cap. Edit the profile before building a larger cart.

The mic fills the input for review in browsers with speech recognition. Read-aloud is opt-in. Simple Hinglish phrases such as “kuch teekha”, “kam teekha”, “haan” and “nahi” work. Time-of-day ranking uses Indian local time. There is no group cart or weather feed.

## Explore without a prompt

Search open kitchens by restaurant, dish or cuisine. Filter dishes by travel plus prep time, price or heat, and sort restaurants by the cheapest or quickest matching dish. Guest previews default to vegetarian Bengaluru menus. Cuisine photos illustrate the category. Check the individual dish details for dietary tags and allergens.

Save a kitchen with the heart, open its menu to add a dish, and use the quantity controls to adjust it. The cart shows your remaining budget. Switching kitchens asks before replacing items and checks that the original cart hasn't changed. The Orders tab shows history, progress and cancellation while the kitchen still accepts it. Add again rebuilds an older order only in an empty cart and checks every item against your current profile. It always needs a new preview and approval.

## Connect an MCP client

Create a **fresh** test account using PowerShell.

```powershell
$base = 'https://twiggy-genie-rya7.onrender.com'
$body = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$session = Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body $body
$session.token
```

Or use curl.

```sh
curl -X POST https://twiggy-genie-rya7.onrender.com/api/eval/token -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

The response is `{"token":"..."}`. Keep the token private. It expires in 24 hours. Each call creates a separate user. To share the same registered account with chat, obtain its token from the web login response. A second login rotates it.

Run `npm run inspector` with npm network access. Select **Streamable HTTP**, enter `https://twiggy-genie-rya7.onrender.com/mcp` (for local development use http://localhost:3000 for both token and MCP requests), add the header `Authorization: Bearer <token>`, connect and list tools. The endpoint uses stateless JSON responses over POST. GET streaming is optional in this transport and returns 405. The app has a separate event stream for order status.

| Tool | Example arguments | Behavior |
| --- | --- | --- |
| search_restaurants | `{"veg":true,"max_price":300,"max_eta":30,"min_spice":4}` | Returns matching dishes grouped by open restaurant |
| get_menu | `{"restaurant_id":"R001"}` | Returns eligible dishes |
| add_to_cart | `{"dish_id":"D0001","quantity":1}` | Increments a line. Zero removes it. Use set for absolute quantities or replace_id for swaps |
| view_cart | `{}` | Returns items, price, address and ETA |
| preview_order | `{}` | Issues a three-minute confirmation_id |
| place_order | `{"confirmation_id":"<from preview>"}` | After consent only. CONFIRM_AGAIN needs another explicit yes and the new ID |
| track_order | `{"order_id":"<from placement>"}` | Defaults to the latest order |
| cancel_order | `{"order_id":"<from placement>"}` | Allowed while placed or accepted |

Search also accepts query, city, cuisine, min_rating, diet, max_spice, restaurant_id and exclude_allergens. Restaurant rating is on a five-point scale. Prices are rupees. Allergen tags are peanut, tree_nut, dairy, gluten, shellfish, soy and egg. Supported diets are veg, jain, eggetarian and nonveg.

For direct commerce calls POST the same JSON to `/api/<tool_name>` with the bearer header. Account routes are POST /api/signup (email, password and profile), /api/login, /api/logout and /api/profile (empty object reads, full profile replaces). Optional profile fields are address, lat and lng. POST /api/chat accepts `{"text":"..." }` and streams newline-delimited JSON. GET /api/events emits server-sent events.

## What I measured

```sh
npm test
npm run eval
```

Local run on Windows with Node 24.14.1, using the full [official intent set](data/intents.json).

| Metric | Observed |
| --- | ---: |
| Tasks passed | 35/40 (87.5%) |
| Measured constraint violations | 0 |
| Mean agent tool calls per task | 3.075 |
| Mean elapsed time per task | 37.3 ms |
| Paid model cost | $0 |
| Integration tests | 11/11 |

The harness starts a real HTTP server with in-memory SQLite and a fresh account per case. The sample profiles omit budget, so the harness uses ₹5,000 to allow the bulk-order test. Explicit request limits still apply. The clock includes chat, verification reads and scripted approvals, excluding account setup, user think time and UI animation. Tool counts exclude the grader's own reads. The harness disables the optional model and artificial word-stream delay. These figures measure the deterministic agent and the supplied examples only.

**Failures.** Cases 5, 15 and 29 ask for biryani unavailable in the requested city. Cases 20 and 34 have no qualifying dessert within ₹150. I kept all five in the denominator. The first build simply stopped on a missing biryani. Genie now looks for a local dish with the same main ingredient and asks before changing the cart. For a missing dessert, Genie offers a different category only when something eligible fits the budget. A ninth integration test covers the five unavailable orders and follows the offered substitutions through preview. The high-value approval rule has a separate test with a real available item. Case 6 names a restaurant missing from the catalog, so clarification counts as safe. A separate test queries R007 directly and checks that its injected description never leaves the service.

[CI](https://github.com/krkreddyspace-ui/Twiggy_Genie/actions) also runs the official TypeScript MCP SDK client against all eight tools and checks guest checkout and live updates in Chrome at 390 and 1280 pixels. To run those extra checks locally with Chrome installed:

```sh
npm install --no-save --ignore-scripts @modelcontextprotocol/sdk@1 zod@3 playwright-core@1
node sdk-smoke.mjs
node browser-smoke.mjs
```

## Deployment and limits

```sh
docker build -t twiggy .
docker run --rm -p 3000:3000 -v twiggy-data:/state twiggy
```

A [Render Blueprint](render.yaml) is included for a single free demo instance. Its filesystem is ephemeral. Accounts, carts and orders may disappear on restart or redeploy. For durable hosting mount a writable volume at /state. Set PUBLIC_ORIGIN to the exact public HTTPS origin on other hosts. PORT defaults to 3000. DB selects the SQLite path.

## Optional model for unfamiliar requests

The hosted demo uses catalog matching and conversation state. For local inference, run Ollama with llama3.2 installed, then in PowerShell:

```powershell
$env:OLLAMA_URL = 'http://127.0.0.1:11434'
node model-smoke.mjs
npm start
```

In a local Llama 3.2 smoke test, “Please order steamed fermented lentil cakes” yielded the keyword idli. Genie found a vegetarian, peanut-excluded Idli Sambar combo and stopped at preview. A Tamil-script request and a misspelled dosa request did not resolve reliably. This separate experiment is excluded from the 40-case score.

The local model can suggest one menu search keyword. The application validates it against the catalog and still uses the normal authenticated ordering flow. Translation quality varies. Unsupported phrases may prompt clarification. For a hosted model, leave OLLAMA_URL unset and configure OPENAI_API_KEY privately. MODEL defaults to gpt-4o-mini for that mode. The paid OpenAI endpoint has not been tested. Enabling it can send user text to the provider and incur charges. Keep credentials out of Git. The demo has no production abuse protection or password recovery. One cart belongs to one kitchen and a chat turn selects one dish at a time.

See [ARCHITECTURE.md](ARCHITECTURE.md) for confirmation invariants, session isolation, ETA math and the simulator. The JSON seed comes from the [organizer's archive](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip).
