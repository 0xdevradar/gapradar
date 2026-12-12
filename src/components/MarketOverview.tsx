import type { RadarRow } from '../lib/types'
import { formatCompactUsd } from '../lib/format'
import { Icon } from './Icon'

export function MarketOverview({ rows }: { rows: RadarRow[] }) {
  const trading = rows.filter((row) => row.pair !== null)
  const priced = trading.filter((row) => row.token.navPrice !== null && row.token.navPrice > 0).length
  const knownLiquidity = trading.flatMap((row) => row.pair?.liquidityUsd == null ? [] : [row.pair.liquidityUsd])
  const liquidity = knownLiquidity.length ? knownLiquidity.reduce((total, amount) => total + amount, 0) : null

  return (
    <section className="overview" aria-labelledby="overview-title">
      <div className="overview__intro">
        <div className="eyebrow"><span className="base-square" /> PRICE DISCOVERY, AROUND THE CLOCK</div>
        <h2 id="overview-title">Two prices.<br /><span>One clearer picture.</span></h2>
        <p>Wall Street closes. Onchain markets don&rsquo;t.<br className="desktop-break" /> See where tokenized stocks on Base stand against the last official price.</p>
        <a className="overview__link" href="#markets">Explore the radar <Icon name="arrow" /></a>
      </div>
      <div className="overview__metrics" aria-label="Market coverage">
        <div className="overview__metric-head"><span className="eyebrow">THE RADAR / BASE</span><span className="network-tag"><span className="base-square" /> Mainnet</span></div>
        <div className="overview__metric-grid">
          <div><span className="metric-label">Stocks trading</span><strong>{trading.length}</strong><span className="metric-foot">With an onchain pool</span></div>
          <div><span className="metric-label">Pool liquidity</span><strong>{formatCompactUsd(liquidity)}</strong><span className="metric-foot">Deepest pool per stock</span></div>
        </div>
        <div className="coverage"><div className="coverage__labels"><span>Official price coverage</span><span>{priced} / {trading.length}</span></div><div className="coverage__track" role="meter" aria-label="Trading stocks with an official price" aria-valuemin={0} aria-valuemax={Math.max(trading.length, 1)} aria-valuenow={priced}><span style={{ width: `${trading.length ? (priced / trading.length) * 100 : 0}%` }} /></div><p>Missing reference prices are always marked.</p></div>
      </div>
    </section>
  )
}