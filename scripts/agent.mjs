// The demo agent. It pays USDC on Base for the radar snapshot, once per call,
// then reads each settlement and prints the Builder Code found in its
// calldata.
//
// Usage: node scripts/agent.mjs [calls]      default 3
// Needs .env (see .env.example): AGENT_PRIVATE_KEY is a small wallet holding
// USDC on Base, and BUILDER_CODE is the Builder Code the calls carry.
// Every call is a real payment. Run it only with the operator's go.

import { x402HTTPClient, wrapFetchWithPayment, x402Client } from '@x402/fetch'
import { ExactEvmScheme } from '@x402/evm/exact/client'
import { BuilderCodeClientExtension, parseBuilderCodeSuffixFromCalldata } from '@x402/extensions/builder-code'
import { privateKeyToAccount } from 'viem/accounts'
import { BUILDER_CODE, RADAR_PATH, readDotEnvSetting } from '../server/config.js'

const SITE = process.env.SITE ?? 'https://gapradar-pi.vercel.app'
const RPC = 'https://mainnet.base.org'
const calls = Math.max(1, Math.min(20, Number(process.argv[2] ?? 3)))

const privateKey = readDotEnvSetting('AGENT_PRIVATE_KEY')
if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
  console.error('AGENT_PRIVATE_KEY is missing from .env, or it is not a 32-byte key.')
  process.exit(1)
}
// Without the code the payment would be a Base transaction the project cannot
// be credited for, so nothing is paid.
if (BUILDER_CODE === '') {
  console.error('BUILDER_CODE is missing from .env.')
  process.exit(1)
}

const signer = privateKeyToAccount(privateKey)
console.log('agent wallet:', signer.address)
console.log('builder code:', BUILDER_CODE)

const client = new x402Client()
client.register('eip155:*', new ExactEvmScheme(signer, { rpcUrl: RPC }))
client.registerExtension(new BuilderCodeClientExtension(BUILDER_CODE))
const http = new x402HTTPClient(client)
const paidFetch = wrapFetchWithPayment(fetch, client)

async function rpc(method, params) {
  const response = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const payload = await response.json()
  if (payload.error !== undefined) throw new Error(payload.error.message)
  return payload.result
}

const hashes = []
for (let call = 1; call <= calls; call += 1) {
  const startedAt = Date.now()
  try {
    const response = await paidFetch(SITE + RADAR_PATH, { headers: { Accept: 'application/json' } })
    const result = await http.processResponse(response)
    const body = result.body !== null && typeof result.body === 'object' ? result.body : {}
    const tokens = Array.isArray(body.tokens) ? body.tokens.length : 'none'
    const header = result.header ?? {}
    console.log(
      `call ${call}: HTTP ${result.status} | payment ${result.paymentStatus} | ${Date.now() - startedAt} ms | tokens ${tokens} | generated ${body.generatedAt ?? 'none'}`,
    )
    // The settle result names the transaction; older responses named it a hash.
    const hash = typeof header.transaction === 'string' ? header.transaction : typeof header.txHash === 'string' ? header.txHash : null
    if (hash !== null) {
      hashes.push(hash)
      console.log(`   settled: ${hash} | network ${header.network ?? ''} | payer ${(header.payer ?? '').toLowerCase()}`)
    } else {
      console.log(`   settlement header: ${JSON.stringify(header).slice(0, 700)}`)
      if (result.paymentStatus !== 'settled') console.log(`   body: ${JSON.stringify(body).slice(0, 700)}`)
    }
  } catch (error) {
    console.log(`call ${call} FAILED: ${error instanceof Error ? error.message : String(error)}`)
  }
}

// A settlement is returned as soon as it is broadcast, so the public node can
// need a few seconds before it knows the transaction.
for (const hash of hashes) {
  let tx = null
  for (let attempt = 0; attempt < 8 && tx === null; attempt += 1) {
    tx = await rpc('eth_getTransactionByHash', [hash]).catch((error) => ({ error: error.message }))
    if (tx === null) await new Promise((resolve) => setTimeout(resolve, 5000))
  }
  if (tx === null || tx.error !== undefined || tx.input === undefined) {
    console.log(`tx ${hash}: not readable (${tx === null ? 'not found after 40 s' : (tx.error ?? 'no calldata')})`)
    continue
  }
  const attribution = parseBuilderCodeSuffixFromCalldata(tx.input)
  const found = attribution !== undefined && attribution.a === BUILDER_CODE
  console.log(`tx ${hash}: builder code on-chain ${found ? attribution.a : attribution === undefined ? 'NOT FOUND' : JSON.stringify(attribution)} | all fields: ${JSON.stringify(attribution)}`)
  const receipt = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null)
  if (receipt !== null && receipt.status !== '0x1') console.log(`tx ${hash}: receipt status ${receipt.status} (not a success)`)
}
