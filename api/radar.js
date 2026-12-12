// The paid endpoint, served at /api/radar. The app itself is in server/, so it
// can also be run and checked outside the serverless host.

import app from '../server/endpoint.js'

export const maxDuration = 30

export default app
