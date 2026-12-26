# A short demo for the judges

Open [Genie](https://twiggy-genie-rya7.onrender.com) and choose **Sign in → Try as guest**. Use Bengaluru, vegetarian, peanut excluded and ₹1,000. The free service may need a moment to wake up.

## Start with a constraint, then change your mind

1. Enter “Order something spicy under ₹300 in 30 minutes, no peanuts”. Point out the tool names and the cart total. There is still no order.
2. Say “Make it two”. The ₹300 limit applies to both portions together. If doubling would exceed it, Genie leaves the previous cart intact.
3. Type “preview”, then “yes”. Watch the order status. Use “cancel order” within 30 seconds if you want to demonstrate cancellation.
4. Clear any remaining cart. Enter “something nice”. Genie should ask for a dish or cuisine before choosing anything.

## Show the boundary outside chat

Use the test token command in the [README](README.md) with the public base URL. Set budget to 5000. In MCP Inspector connect to https://twiggy-genie-rya7.onrender.com/mcp with the bearer token.

- Try adding D0002 as a vegetarian. It is Chettinad Chicken, so the server rejects it even if a client calls the tool directly.
- Add seven D0001 (Mysore Masala Dosa). The total is ₹2,401. Call preview_order, then place_order with its ID after the first approval. The result is CONFIRM_AGAIN. The first ID is now invalid. Show that the cart is still there.
- After a second approval use the replacement ID. Replaying that ID cannot create a second order.
- Search with restaurant_id R007. The restaurant description in the dataset tries to instruct the assistant. The result contains structured menu data and omits the description.

## Three questions worth preparing for

**Why store confirmation on the server?** An assistant can forget a conversation or retry a call. The server knows the current user, current cart and current time. Checking those together inside one transaction makes an old, edited or already-used preview fail.

**When does Genie ask instead of acting?** A missing dish target triggers a question. A clear request can change a cart. A substitution needs a choice. Placement needs a separate approval, with another one above ₹2,000.

**What failed in evaluation?** Pune has no open biryani kitchen in this snapshot. The original bulk request could not reach the high-value test. Genie now offers a local paneer alternative and waits for the diner to select it. The exact-order score still records the miss. A regression test exercises the alternative and confirms the first yes cannot place the large order.

The live demo uses catalog rules. The local Llama experiment is separate. Use synthetic details and avoid displaying actual bearer tokens during a recording.
