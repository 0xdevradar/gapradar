// The on-chain side of GapRadar: what a paid call costs and where it goes.
// The settings come from .env (see server/dotenv.js) or from the environment,
// never from this file. Everything here is public: the payment request sends
// it to every caller.

import { readDotEnv } from './dotenv.js'

const localEnv = readDotEnv(new URL('../.env', import.meta.url))

function setting(name, fallback = '') {
  const value = process.env[name] ?? localEnv[name]
  const trimmed = value === undefined ? '' : value.trim()
  return trimmed === '' ? fallback : trimmed
}

// The project's settings as a whole, for the scripts that need more than the
// ones above (the demo agent reads its own wallet key this way).
export function readDotEnvSetting(name) {
  return setting(name)
}

// Base mainnet.
export const NETWORK = 'eip155:8453'
// USDC on Base, the default asset of the network.
export const ASSET = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
// One snapshot for one cent.
export const PRICE = '$0.01'
// The operator's Builder Code from the Base dashboard. Every settlement carries
// it in its calldata, so each paid call is a Base transaction that is known to
// be this project's. Empty when it is not set, and then no payment is taken.
export const BUILDER_CODE = setting('BUILDER_CODE')
// The wallet that receives the payments. PAY_TO_ADDRESS overrides the default
// without a deploy.
export const PAY_TO = setting('PAY_TO_ADDRESS', '0x46f0Dd464C7884dB16d0eC46F779971CfE132f99')
export const RADAR_PATH = '/api/radar'
// A public facilitator: no account is needed, and it declares the builder-code
// extension, so it is the one that puts the code on-chain.
export const FACILITATOR_URL = 'https://facilitator.payai.network'
