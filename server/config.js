// The on-chain side of GapRadar: what a paid call costs and where it goes.
// Everything here is public. The payment request sends it to every caller.

// Base mainnet.
export const NETWORK = 'eip155:8453'
// USDC on Base, the default asset of the network.
export const ASSET = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
// One snapshot for one cent.
export const PRICE = '$0.01'
// The operator's wallet. PAY_TO_ADDRESS changes it without a deploy.
export const PAY_TO = process.env.PAY_TO_ADDRESS || '0x46f0Dd464C7884dB16d0eC46F779971CfE132f99'
// The operator's Builder Code, written into every settlement's calldata.
export const BUILDER_CODE = 'bc_wmsyikva'
export const RADAR_PATH = '/api/radar'
// A public facilitator: no account is needed, and it declares the builder-code
// extension, so it is the one that puts the code on-chain.
export const FACILITATOR_URL = 'https://facilitator.payai.network'
