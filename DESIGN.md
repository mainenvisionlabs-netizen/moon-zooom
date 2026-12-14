# Moon Zooom — design blueprint

A business site for a vintage shop, dressed like a night-time gig flyer. The seal is the cover. Under it: what the shop sells, where to follow and shop online, and how to walk in the door.

## Why this shape

The artwork is already a finished poster: name, year, address, and the whole world of the shop. Putting another headline on top of it would waste it. The first screen gives the seal the entire frame. The welcome line, “A home for the weirdos,” starts underneath.

Navigation uses plain words: Home, Shop, Our Story, Visit. The voice can be strange; the way around the site cannot.

The references share a night mood and do not share a costume. Lost Boys is Santa Cruz after dark: leather, fog, red mouths, a ticket to something you should not be at. The Cure, the Smiths, and Bauhaus are in the black ground, the romantic serif, and the gig-flyer type. Dracula is the admission stub and the jewelry that looks borrowed and never returned. The seal already has the mouths.

Santa Cruz stays in the margin: “Santa Cruz · since 1996,” the bay’s weather in the copy, the avenue in the address. No surf, no boardwalk clip art.

## Color

The seal is the palette. Everything else is an ink with one job, the way a risograph shop prints a zine.

| Ink | Hex | Job |
| --- | --- | --- |
| Black | `#050505` | The stage. Matches the seal’s ground so the hero has no box around it. |
| Cyan | `#00A7B7` | The sky inside the seal. The clothing poster, and the secret page. |
| Yellow | `#FDC20A` | The wordmark. Headlines’ second line, the nav rule, the billboard, buttons, the eBay card. |
| Red | `#E31C10` | The mouths. Drop cap, photo and poster shadows, “are” in the story headline. |
| Electric blue | `#3D6BFF` | The lede rule, and the cursor ring. |
| Purple | `#7A3CFF` | The online section’s halftone ground, and print misregistration elsewhere. |
| Pink | `#FF4D8D` | The jewelry poster, the Instagram card, the header follow button. |
| Lime | `#D8FF3C` | The collectibles poster, the Depop card, the award sticker, focus, and the star you can find. |

Body text on black is `#F4EFE4`. Secondary text is `#D8D2C6`. Poster and card type is near-black on cyan, pink, lime, and yellow. Red is never small text; it is a stamp, a shadow, a drop cap, or one large word.

## Type

- **Tilt Warp** for headlines, the wordmark, buttons, card verbs, and the big poster numbers. The psychedelic lettering: warped, groovy, still readable at poster size. Long sentences do not use it.
- **Figtree** for everything you actually read. A plain, modern sans so the warped headlines stay the loud part. Italic when the shop is being wry.
- **Special Elite** for photo captions, kickers, handles, facts, and the side mark. Printed ephemera.

Body text stays on a straight baseline. The groove is in the letterforms, the two-line headline (second line in yellow, printed slightly out of register), and the seal itself.

## Follow and shop online

Instagram, Depop, and eBay are the shop’s reach beyond Pacific Avenue, so they get three placements:

- **Header, every page.** A pink “Follow us” pill that goes straight to Instagram.
- **“The racks don’t close at six.”** On the home page this sits on black, directly under the seal. Three oversized cards: pink Instagram, lime Depop, yellow eBay. Each card is a sticker slapped slightly crooked, with a hard black shadow. On hover it straightens and lifts; on press it sinks into its shadow like a real button. With reduced motion asked for, the cards sit flat and still. It appears on Home, Shop, and Visit.
- **Footer, every page.** Three outlined chips.

Instagram has no link or API that makes a visitor follow an account automatically, and doing it without their tap would be a violation of Instagram’s rules. The cards link to the profile; on a phone that opens the Instagram app on the profile, where Follow is one tap.

## The pages

**Home.** The seal fills the first frame. Then “A home for the weirdos,” the lede, a lime award sticker (voted Best Vintage Clothing in Good Times’ Best of Santa Cruz, 20+ times), and the facts: hours, address, phone. Then three full-bleed posters (cyan clothing, pink jewelry, lime collectibles and costume), a yellow billboard, and the visit block: the Santa Carla mural (yellow frame, hard red shadow) beside the address, hours, phone, and a link to Downtown Santa Cruz.

**Shop.** “In the shop, and online.” The weirdos poster sits beside the intro. The online cards come right after, then the three departments in longer form.

**Our Story.** “We are the weirdos, mister.” The poster stays pinned beside the story on wide screens. The story is the owner’s own words: San Jose in 1992, Reed and Lucy, Pacific Avenue in 1996, Terri’s decade, the lockdown, the new ownership. A pull quote, a five-line timeline, and a link to visit.

**Visit.** The Santa Carla mural beside the address, hours, phone, email, directions, and the Downtown Association of Santa Cruz link. The online cards sit underneath for people who can’t make it in.

**The star.** `night.html`, `noindex`, linked only from the star in the seal and in the tab order. Finding it is the reward.

**404.** A wrong aisle. The number is the poster.

## Motion

Two things move, and both answer the visitor. The cursor: a yellow moon in an electric-blue ring, on a fine pointer only, red on links and lime on the star. The online cards: lift on hover, sink on press. Nothing autoplays, nothing parallaxes. Reduced motion turns both off.

## Facts

Founded in San Jose in 1992 by Reed and Lucy. Santa Cruz shop on Pacific Avenue since 1996. Terri ran it for more than a decade. New ownership since the COVID-19 lockdown. Stock spans the 1890s through the 1990s. Voted Best Vintage Clothing in Good Times’ Best of Santa Cruz over 20 times. Open every day, 11 a.m. to 6 p.m. No prices, no made-up inventory.

## Photos and outbound marks

Lost Boys stills are styling references, each used once: the full-length group on the Shop clothing poster, the close-up on the Shop jewelry poster, the poster art as a wide strip at the end of Our Story. The Santa Carla mural replaces the old admit-one ticket on Home. Visit uses a photograph of the storefront instead. A separate Inside page shows twelve photographs of the shop floor, chosen from a larger set and arranged as a walk from the aisle to the cases.  Online buttons lead with the platform name and use recognizable marks: the Instagram gradient tile, a red Depop tile, and the four-color eBay wordmark. The footer links to the Downtown Association of Santa Cruz on every main page.
