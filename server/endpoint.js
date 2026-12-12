// The paid endpoint. A caller without payment gets HTTP 402 and the payment
// request. With a valid payment the facilitator settles it on Base, and the
// route answers the agent snapshot. Every settlement carries the Builder Code,
// so the usage of the endpoint is visible on-chain.

import express from 'express'
import { HTTPFacilitatorClient } from '@x402/core/server'
import { ExactEvmScheme } from '@x402/evm/exact/server'
import { paymentMiddleware, x402ResourceServer } from '@x402/express'
import { BUILDER_CODE as BUILDER_CODE_KEY, declareBuilderCodeExtension } from '@x402/extensions/builder-code'
import { BUILDER_CODE, FACILITATOR_URL, NETWORK, PAY_TO, PRICE, RADAR_PATH } from './config.js'
import { getRadar } from './radar.js'

const facilitator = new HTTPFacilitatorClient({ url: FACILITATOR_URL })
const resourceServer = new x402ResourceServer(facilitator).register(NETWORK, new ExactEvmScheme())

const app = express()
app.disable('x-powered-by')
// Behind the hosting proxy, so the request is read as the https call it is.
app.set('trust proxy', 1)

if (BUILDER_CODE === '') {
  // Fail closed. A payment taken without the Builder Code would be a Base
  // transaction the project cannot be credited for, so the endpoint stays off
  // until the code is set in .env or in the environment.
  app.use((_req, res) => {
    res.status(503).json({
      error: 'The endpoint is not configured',
      detail: 'BUILDER_CODE is not set. Put it in .env, or in the environment of the host.',
    })
  })
} else {
  // The app has one route. A serverless host serves a function file under the
  // path of its name, and mounts it with that path, so a request can arrive as
  // "/api/radar" or as "/" depending on the file. Every request that reaches
  // this app is for the route, so the path is set to the declared shape.
  app.use((req, _res, next) => {
    const queryAt = req.url.indexOf('?')
    const path = queryAt === -1 ? req.url : req.url.slice(0, queryAt)
    if (path !== RADAR_PATH) req.url = RADAR_PATH + (queryAt === -1 ? '' : req.url.slice(queryAt))
    next()
  })

  app.use(
    paymentMiddleware(
      {
        [`GET ${RADAR_PATH}`]: {
          accepts: { scheme: 'exact', price: PRICE, network: NETWORK, payTo: PAY_TO },
          description: 'GapRadar snapshot: tokenized stocks on Base against the last official price',
          mimeType: 'application/json',
          extensions: { [BUILDER_CODE_KEY]: declareBuilderCodeExtension(BUILDER_CODE) },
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
}

export default app
