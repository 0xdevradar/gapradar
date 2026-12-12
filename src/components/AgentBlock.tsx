import { useState } from 'react'
import { AGENT_ENDPOINT, AGENT_PRICE_USDC, BUILDER_CODE, PAY_TO } from '../lib/onchain'

// The on-chain side of the project: agents pay per call, people read for free.
export function AgentBlock() {
  const [copied, setCopied] = useState(false)

  const copyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(AGENT_ENDPOINT)
    } catch {
      // Without a clipboard the address stays visible and selectable.
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <section className="agents" aria-labelledby="agents-title">
      <div>
        <h2 className="agents__title" id="agents-title">
          For agents
        </h2>
        <p className="agents__lead">
          The same radar as one JSON document, per call. An agent pays{' '}
          <strong>{AGENT_PRICE_USDC} USDC on Base</strong>, with x402.
        </p>
        <p className="agents__detail">
          Every call is one Base transaction that carries the Builder Code <code>{BUILDER_CODE}</code>. This page stays
          free for people.
        </p>
        <dl className="agents__facts">
          <div>
            <dt>Network</dt>
            <dd>Base</dd>
          </div>
          <div>
            <dt>Asset</dt>
            <dd>USDC</dd>
          </div>
          <div>
            <dt>Price</dt>
            <dd>{AGENT_PRICE_USDC} per call</dd>
          </div>
          <div>
            <dt>Builder Code</dt>
            <dd>
              <code>{BUILDER_CODE}</code>
            </dd>
          </div>
          <div>
            <dt>Payments go to</dt>
            <dd>
              <code>{PAY_TO}</code>
            </dd>
          </div>
        </dl>
      </div>
      <div className="agents__call">
        <code className="agents__endpoint">{AGENT_ENDPOINT}</code>
        <button type="button" className="button button--small" onClick={() => void copyEndpoint()}>
          {copied ? 'Copied' : 'Copy endpoint'}
        </button>
      </div>
    </section>
  )
}
