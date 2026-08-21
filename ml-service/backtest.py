"""
backtest.py  —  Stage 5 update
Same logic, updated compute_features with 10 features.
"""

from flask import Blueprint, request, jsonify
import yfinance as yf
import pandas as pd
import numpy as np
import joblib
import re

backtest_bp = Blueprint('backtest', __name__)

try:
    _model    = joblib.load('model.pkl')
    _features = joblib.load('features.pkl')
    MODEL_OK  = True
except Exception:
    _model    = None
    _features = []
    MODEL_OK  = False

LABELS = {0: 'SELL', 1: 'HOLD', 2: 'BUY'}
VALID_SYMBOL = re.compile(r'^[A-Z0-9.\-]{1,20}$')

def safe_download(symbol):
    try:
        df = yf.download(symbol, period='6mo', interval='1d',
                         auto_adjust=True, progress=False)
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)
        return df
    except Exception:
        return pd.DataFrame()

def compute_features(df):
    df = df.copy()
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)

    close  = df['Close'].squeeze()
    high   = df['High'].squeeze()
    low    = df['Low'].squeeze()
    volume = df['Volume'].squeeze()

    delta = close.diff()
    gain  = delta.clip(lower=0).rolling(14).mean()
    loss  = (-delta.clip(upper=0)).rolling(14).mean()
    df['rsi'] = 100 - (100 / (1 + gain / loss))

    ema12 = close.ewm(span=12).mean()
    ema26 = close.ewm(span=26).mean()
    df['macd']        = ema12 - ema26
    df['macd_signal'] = df['macd'].ewm(span=9).mean()

    df['momentum_5']  = close.pct_change(5)
    df['momentum_10'] = close.pct_change(10)
    df['vol_change']  = volume.pct_change()

    sma20 = close.rolling(20).mean()
    std20 = close.rolling(20).std()
    df['bb_position'] = (close - sma20) / (2 * std20 + 1e-9)

    up_move   = high.diff()
    down_move = -low.diff()
    plus_dm   = np.where((up_move > down_move) & (up_move > 0), up_move, 0.0)
    minus_dm  = np.where((down_move > up_move) & (down_move > 0), down_move, 0.0)
    tr = pd.concat([
        high - low,
        (high - close.shift()).abs(),
        (low  - close.shift()).abs(),
    ], axis=1).max(axis=1)
    atr14    = tr.rolling(14).mean()
    plus_di  = 100 * pd.Series(plus_dm,  index=df.index).rolling(14).mean() / (atr14 + 1e-9)
    minus_di = 100 * pd.Series(minus_dm, index=df.index).rolling(14).mean() / (atr14 + 1e-9)
    dx       = 100 * (plus_di - minus_di).abs() / (plus_di + minus_di + 1e-9)
    df['adx'] = dx.rolling(14).mean()

    obv_raw = (np.sign(close.diff()) * volume).fillna(0).cumsum()
    df['obv_change'] = obv_raw.pct_change(10)
    df['atr_pct']    = atr14 / (close + 1e-9)

    return df

def compute_metrics(trades, prices, initial_cash=10000):
    if not trades:
        return {'totalReturn': 0.0, 'winRate': 0.0, 'totalTrades': 0,
                'maxDrawdown': 0.0, 'vsBuyAndHold': 0.0, 'trades': []}

    cash, holding, buy_price = initial_cash, 0.0, 0.0
    equity_curve, closed_trades = [], []
    close_arr = prices.squeeze().values

    for i, price in enumerate(close_arr):
        signal = trades[i] if i < len(trades) else 'HOLD'
        if signal == 'BUY' and holding == 0 and cash > 0:
            holding, buy_price, cash = cash / price, price, 0
        elif signal == 'SELL' and holding > 0:
            pnl = (price - buy_price) / buy_price * 100
            closed_trades.append({'buyPrice': round(float(buy_price), 2),
                                   'sellPrice': round(float(price), 2),
                                   'pnl': round(float(pnl), 2)})
            cash, holding = holding * price, 0.0
        equity_curve.append(cash + holding * price)

    if holding > 0:
        last = float(close_arr[-1])
        pnl  = (last - buy_price) / buy_price * 100
        closed_trades.append({'buyPrice': round(float(buy_price), 2),
                               'sellPrice': round(last, 2), 'pnl': round(float(pnl), 2)})
        cash = holding * last

    total_return = round((cash - initial_cash) / initial_cash * 100, 2)
    wins         = [t for t in closed_trades if t['pnl'] > 0]
    win_rate     = round(len(wins) / len(closed_trades) * 100, 1) if closed_trades else 0.0
    eq           = np.array(equity_curve)
    peak         = np.maximum.accumulate(eq)
    max_drawdown = round(float(((eq - peak) / peak * 100).min()), 2)
    bh_return    = round((float(close_arr[-1]) - float(close_arr[0])) / float(close_arr[0]) * 100, 2)

    return {'totalReturn': total_return, 'winRate': win_rate,
            'totalTrades': len(closed_trades), 'maxDrawdown': max_drawdown,
            'vsBuyAndHold': round(total_return - bh_return, 2),
            'buyAndHold': bh_return, 'trades': closed_trades[-10:]}

def rsi_signals(df):
    return ['BUY' if r < 30 else 'SELL' if r > 70 else 'HOLD'
            for r in df['rsi'].fillna(50)]

def ml_signals(df):
    if not MODEL_OK:
        return ['HOLD'] * len(df)
    try:
        return [LABELS[int(p)] for p in _model.predict(df[_features].values)]
    except Exception:
        return ['HOLD'] * len(df)

@backtest_bp.route('/backtest', methods=['POST'])
def backtest():
    body = request.get_json(silent=True)
    if not body:
        return jsonify({'error': 'Request body must be JSON'}), 400

    raw = body.get('symbol', '').strip().upper()
    if not raw or not VALID_SYMBOL.match(raw):
        return jsonify({'error': f'Invalid symbol: {raw}'}), 400

    try:
        df = safe_download(raw)
        if df.empty or len(df) < 30:
            df = safe_download(f"{raw}.NS")
        if df.empty:
            return jsonify({'error': f'No data found for {raw}'}), 404
        if len(df) < 30:
            return jsonify({'error': f'Not enough data for {raw}'}), 422

        df    = compute_features(df)
        df    = df.dropna(subset=['rsi'])
        close = df['Close']

        r_signals  = rsi_signals(df)
        rsi_result = compute_metrics(r_signals, close)

        df_ml     = df.dropna(subset=_features) if MODEL_OK else df
        m_signals = ml_signals(df_ml)
        pad       = len(df) - len(m_signals)
        m_signals = (['HOLD'] * pad) + m_signals
        ml_result = compute_metrics(m_signals, close)

        return jsonify({
            'symbol': raw, 'period': '6mo',
            'rsi': rsi_result, 'ml': ml_result if MODEL_OK else None,
            'mlAvailable': MODEL_OK,
        })

    except Exception as e:
        return jsonify({'error': f'Backtest failed: {str(e)}'}), 500