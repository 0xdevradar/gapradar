// The paid endpoint. A caller without payment gets HTTP 402 and the payment
// request. With a valid payment the facilitator settles it on Base, and this
// function answers the agent snapshot. Every settlement carries the Builder
// Code, so the usage of the endpoint is visible on-chain.

import express from 'express'
import { HTTPFacilitatorClient } from '@x402/core/server'
import { ExactEvmScheme } from '@x402/evm/exact/server'
import { paymentMiddleware, x402ResourceServer } from '@x402/express'
import { BUILDER_CODE, declareBuilderCodeExtension } from '@x402/extensions/builder-code'
import { BUILDER_CODE as APP_BUILDER_CODE, FACILITATOR_URL, NETWORK, PAY_TO, PRICE, RADAR_PATH } from '../server/config.js'
import { getRadar } from '../server/radar.js'

// Verify, the two upstream calls and settle can outlast the default limit.
export const maxDuration = 30

const facilitator = new HTTPFacilitatorClient({ url: FACILITATOR_URL })
const resourceServer = new x402ResourceServer(facilitator).register(NETWORK, new ExactEvmScheme())

const app = express()
app.disable('x-powered-by')

app.use(
  paymentMiddleware(
    {
      [`GET ${RADAR_PATH}`]: {
        accepts: { scheme: 'exact', price: PRICE, network: NETWORK, payTo: PAY_TO },
        description: 'GapRadar snapshot: tokenized stocks on Base against the last official price',
        mimeType: 'application/json',
        extensions: { [BUILDER_CODE]: declareBuilderCodeExtension(APP_BUILDER_CODE) },
      },
    },
    resourceServer,
  ),
)

app.get(RADAR_PATH, async (_req, res) => {
  try {
    const body = await getRadar()
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).json(body)
  } catch (error) {
    res.status(503).json({
      error: 'The data sources could not be read',
      detail: error instanceof Error ? error.message : String(error),
    })
  }
})

export default app
