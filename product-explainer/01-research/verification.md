# FirstStore Android | Product research

The film follows a single order from a customer to a local shop and a rider. Mira, the order, shop, address, basket, prices and timing are examples. The reason to open FirstStore is concrete. A missing ingredient can be ordered without leaving guests waiting while someone goes shopping. The order's progress remains visible to the customer as responsibility changes hands.

## Evidence and boundaries

- The root README and product decisions describe local franchise fulfillment. The current Android entry point and mobile notes describe a unified application. The separate older customer and rider APKs are not the version filmed.
- MainActivity.kt selects the customer, partner and rider portals. Session.kt and AuthScreen.kt normally maintain role-specific authenticated sessions. The filming build used local fixture responses in the session layer. No customer accounts or transactions were used.
- CustomerPortal.kt contains the product grid, category filter, search, quantity controls, cart persistence, saved-address selection, billing, COD submission, confirmation and order tracking. The sample features one litre of milk and a packet of biscuits. Their ₹109 subtotal plus ₹20 delivery gives ₹129. Prices illustrate the calculation only.
- PartnerPortal.kt provides store selection, incoming orders, acceptance, picking and packing. RiderPortal.kt contains pickup and delivery steps. The customer, partner and rider routes under apps/api/src/modules implement the corresponding operations, with order, stock, store and rider records. The story illustrates both code checks without showing usable codes.
- The pilot city and category examples in the project give the setting for a grocery errand. The specific value illustrated is that the customer's basket, the shop's checklist and the rider's pickup refer to one order. No competitive ranking or guaranteed delivery speed is asserted.

## Exclusions

The older feature audit mixes current and historical states. The film does not promise payment integrations, scheduled delivery, automatic substitutions, live ETA precision or geographic coverage. Firebase sign-in, live sockets, location, push delivery, physical fulfillment and code validation against the live service have not been tested in this production. The filmed interaction is local. The illustrated handoff and route are narrative animation.

The CSV inventories the source and documentation examined in the repository. The V02 paths and four-second opening were taken from the existing brand collection. No production logic or application branding was replaced.
