"""
strategy.py  —  SmartTrader Stage 3
Market awareness layer + rule-based signal filters.

Filters applied (both together):
  1. Market downtrend → block BUY → force HOLD
  2. RSI and ML disagree → downgrade to HOLD
"""

from flask import Blueprint, request, jsonify
import yfinance as yf
import pandas as pd
import re

strategy_bp = Blueprint('strategy', __name__)

VALID_SYMBOL = re.compile(r'^[A-Z0-9.\-]{1,20}$')

# ── Market index auto-detection ────────────────────────────────────────────────
def detect_index(symbol):
    """
    Indian stocks end with .NS or .BO → use NIFTY 50
    Everything else → use S&P 500
    """
    s = symbol.upper()
    if s.endswith('.NS') or s.endswith('.BO'):
        return { 'index': '^NSEI', 'name': 'NIFTY 50', 'market': 'IN' }
    return { 'index': '^GSPC', 'name': 'S&P 500', 'market': 'US' }

# ── Fetch index trend ──────────────────────────────────────────────────────────
def get_market_trend(index_symbol):
    """
    Downloads 3 months of index data.
    Trend = UP if 20-day SMA > 50-day SMA, else DOWN.
    Returns dict with trend, change%, and index name.
    """
    try:
        df = yf.download(index_symbol, period='3mo', interval='1d',
                         auto_adjust=True, progress=False)

        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)

        if df.empty or len(df) < 20:
            return { 'trend': 'UNKNOWN', 'change': 0.0, 'error': 'Not enough index data' }

        close = df['Close'].squeeze()

        sma20 = float(close.rolling(20).mean().iloc[-1])
        sma50 = float(close.rolling(50).mean().iloc[-1]) if len(close) >= 50 else sma20

        trend = 'UP' if sma20 > sma50 else 'DOWN'

        # 1-month % change
        one_month_ago = close.iloc[-22] if len(close) >= 22 else close.iloc[0]
        change = round((float(close.iloc[-1]) - float(one_month_ago)) / float(one_month_ago) * 100, 2)

        return {
            'trend':  trend,
            'change': change,
            'sma20':  round(sma20, 2),
            'sma50':  round(sma50, 2),
            'error':  None,
        }

    except Exception as e:
        return { 'trend': 'UNKNOWN', 'change': 0.0, 'error': str(e) }

# ── Strategy filters ───────────────────────────────────────────────────────────
def apply_filters(rsi_rec, ml_rec, market_trend, ml_available):
    """
    Applies both filters and returns final recommendation + reasoning.

    Filter 1: Block BUY in market downtrend
    Filter 2: Require RSI + ML agreement for BUY/SELL

    Returns:
        final_rec   : 'BUY' | 'HOLD' | 'SELL'
        signal_type : 'strong' | 'blocked' | 'conflict' | 'normal'
        filters     : list of filter results with explanation
    """
    filters    = []
    final_rec  = rsi_rec
    signal_type = 'normal'

    # ── Filter 1: Market downtrend blocks BUY ─────────────────────────────────
    market_blocked = False
    if market_trend == 'DOWN' and rsi_rec == 'BUY':
        market_blocked = True
        filters.append({
            'name':    'Market Trend Filter',
            'result':  'BLOCKED',
            'detail':  f'BUY blocked — market is in downtrend',
            'icon':    '⛔',
        })
        final_rec   = 'HOLD'
        signal_type = 'blocked'
    else:
        filters.append({
            'name':   'Market Trend Filter',
            'result': 'PASSED',
            'detail': f'Market is in {"uptrend ↑" if market_trend == "UP" else "downtrend ↓" if market_trend == "DOWN" else "unknown trend"}',
            'icon':   '✓' if market_trend == 'UP' else '⚠',
        })

    # ── Filter 2: RSI + ML agreement check ────────────────────────────────────
    if ml_available and ml_rec:
        agrees = (rsi_rec == ml_rec)

        if not agrees and not market_blocked:
            # Disagreement — downgrade to HOLD unless already HOLD
            if final_rec in ('BUY', 'SELL'):
                filters.append({
                    'name':   'Signal Agreement Filter',
                    'result': 'CONFLICT',
                    'detail': f'RSI says {rsi_rec}, ML says {ml_rec} — downgraded to HOLD',
                    'icon':   '⚠',
                })
                final_rec   = 'HOLD'
                signal_type = 'conflict'
            else:
                filters.append({
                    'name':   'Signal Agreement Filter',
                    'result': 'NOTED',
                    'detail': f'RSI says {rsi_rec}, ML says {ml_rec} — both HOLD, no change',
                    'icon':   '→',
                })
        elif agrees and final_rec in ('BUY', 'SELL') and not market_blocked:
            filters.append({
                'name':   'Signal Agreement Filter',
                'result': 'STRONG',
                'detail': f'RSI and ML both say {rsi_rec} — strong signal ✓',
                'icon':   '✓',
            })
            signal_type = 'strong'
        else:
            filters.append({
                'name':   'Signal Agreement Filter',
                'result': 'PASSED',
                'detail': f'RSI: {rsi_rec}  ·  ML: {ml_rec}',
                'icon':   '✓',
            })
    else:
        filters.append({
            'name':   'Signal Agreement Filter',
            'result': 'SKIPPED',
            'detail': 'ML service offline — using RSI only',
            'icon':   '—',
        })

    return final_rec, signal_type, filters

# ── Summary label ──────────────────────────────────────────────────────────────
SIGNAL_LABELS = {
    'strong':  'Strong signal',
    'blocked': 'BUY blocked',
    'conflict':'Signals conflict',
    'normal':  'Signal detected',
}

# ── Route ──────────────────────────────────────────────────────────────────────
@strategy_bp.route('/strategy', methods=['POST'])
def strategy():
    body = request.get_json(silent=True)
    if not body:
        return jsonify({'error': 'Request body must be JSON'}), 400

    symbol   = body.get('symbol', '').strip().upper()
    rsi_rec  = body.get('rsiRecommendation', 'HOLD').upper()
    ml_rec   = body.get('mlRecommendation', None)
    ml_avail = body.get('mlAvailable', False)

    if not symbol or not VALID_SYMBOL.match(symbol):
        return jsonify({'error': f'Invalid symbol: {symbol}'}), 400

    if rsi_rec not in ('BUY', 'HOLD', 'SELL'):
        return jsonify({'error': f'Invalid rsiRecommendation: {rsi_rec}'}), 400

    # Detect market index
    index_info   = detect_index(symbol)
    market_data  = get_market_trend(index_info['index'])
    market_trend = market_data['trend']

    # Apply filters
    final_rec, signal_type, filters = apply_filters(
        rsi_rec, ml_rec, market_trend, ml_avail
    )

    return jsonify({
        'symbol':          symbol,
        'originalRec':     rsi_rec,
        'finalRec':        final_rec,
        'signalType':      signal_type,
        'signalLabel':     SIGNAL_LABELS.get(signal_type, 'Signal detected'),
        'wasDowngraded':   final_rec != rsi_rec,
        'market': {
            'index':       index_info['name'],
            'indexSymbol': index_info['index'],
            'trend':       market_trend,
            'change1mo':   market_data['change'],
            'error':       market_data.get('error'),
        },
        'filters': filters,
    })