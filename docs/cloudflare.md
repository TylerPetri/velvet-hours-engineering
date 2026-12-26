# Cloudflare deployment

The checkout simulator is a static site hosted by a dedicated Cloudflare Worker named `velvet-hours-engineering`. Its sole custom domain is [engineering.velvethours.studio](https://engineering.velvethours.studio/). The [Wrangler configuration](../wrangler.jsonc) disables workers.dev and version preview URLs. The main studio Worker and the production commerce backend are separate.

## Local check

Open `index.html` directly for a quick preview. For the Cloudflare equivalent, run the following from the extracted repository root with Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [the recovery scenario](http://127.0.0.1:8787/#recover). It starts on step 5 with one charge and a pending order. Select **Check payment** and confirm the charge count stays at one. Stop the server with Control-C. Restart after changing files to rebuild the static bundle.

## Publish from a terminal

For the first deployment, log in to the Cloudflare account that owns the active `velvethours.studio` zone. If you already have a session, check it with `npx wrangler whoami`. No application secrets, database bindings or payment keys are needed.

```sh
npx wrangler login
npx wrangler whoami
npm run deploy
```

The deploy command runs the JavaScript tests, copies an explicit set of public files into `dist/`, runs a Wrangler dry run and deploys the Worker. Run `npm run check` for the same checks without publishing. The Go examples and their tests are independent of the browser build.

Wrangler requests the custom domain on deployment. Cloudflare manages DNS and TLS. If the subdomain already has a CNAME or another service, check its owner before replacing anything. Leave the root domain, mail records and other studio subdomains in place.

After deployment, verify the [recovery link](https://engineering.velvethours.studio/#recover) and [benchmarks](https://engineering.velvethours.studio/#benchmarks). The simulator plays entirely in the browser. URL fragments select views without sending the simulated data to Cloudflare.

## Later changes

Git pushes update GitHub. Run `npm run deploy` separately to publish the checked-out code. No automatic pipeline is included.

- [Cloudflare static assets](https://developers.cloudflare.com/workers/static-assets/)
- [Cloudflare custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- [Back to the README](../README.md)
