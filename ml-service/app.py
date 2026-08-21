from flask import Flask, request, jsonify
from flask_cors import CORS
import yfinance as yf
import pandas as pd
import numpy as np
import joblib
import re

app = Flask(__name__)
CORS(app)

# ── Load model ─────────────────────────────────────────────────────────────────
try:
    model    = joblib.load('model.pkl')
    FEATURES = joblib.load('features.pkl')
    MODEL_OK = True
    print(f"✓ Model loaded — {len(FEATURES)} features: {FEATURES}")
except Exception as e:
    model    = None
    FEATURES = []
    MODEL_OK = False
    print(f"✗ Model load failed: {e}")

LABELS = {0: 'SELL', 1: 'HOLD', 2: 'BUY'}
VALID_SYMBOL = re.compile(r'^[A-Z0-9.\-]{1,20}$')

def validate_symbol(symbol):
    if not symbol or not symbol.strip():
        return None, "Symbol is required"
    s = symbol.strip().upper()
    if not VALID_SYMBOL.match(s):
        return None, f"Invalid symbol format: {symbol}"
    return s, None

# ── compute_features: 10 features (Stage 5) ───────────────────────────────────
def compute_features(df):
    df = df.copy()
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)

    close  = df['Close'].squeeze()
    high   = df['High'].squeeze()
    low    = df['Low'].squeeze()
    volume = df['Volume'].squeeze()

    # RSI
    delta = close.diff()
    gain  = delta.clip(lower=0).rolling(14).mean()
    loss  = (-delta.clip(upper=0)).rolling(14).mean()
    df['rsi'] = 100 - (100 / (1 + gain / loss))

    # MACD
    ema12 = close.ewm(span=12).mean()
    ema26 = close.ewm(span=26).mean()
    df['macd']        = ema12 - ema26
    df['macd_signal'] = df['macd'].ewm(span=9).mean()

    # Momentum
    df['momentum_5']  = close.pct_change(5)
    df['momentum_10'] = close.pct_change(10)

    # Volume change
    df['vol_change'] = volume.pct_change()

    # Bollinger Bands
    sma20 = close.rolling(20).mean()
    std20 = close.rolling(20).std()
    df['bb_position'] = (close - sma20) / (2 * std20 + 1e-9)

    # ADX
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

    # OBV
    obv_raw = (np.sign(close.diff()) * volume).fillna(0).cumsum()
    df['obv_change'] = obv_raw.pct_change(10)

    # ATR normalised
    df['atr_pct'] = atr14 / (close + 1e-9)

    return df

def safe_download(symbol, period='3mo'):
    try:
        df = yf.download(symbol, period=period, interval='1d',
                         auto_adjust=True, progress=False)
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)
        return df
    except Exception:
        return pd.DataFrame()

# ── Register blueprints ────────────────────────────────────────────────────────
from backtest import backtest_bp
from strategy import strategy_bp
app.register_blueprint(backtest_bp)
app.register_blueprint(strategy_bp)

# ── Routes ─────────────────────────────────────────────────────────────────────
@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        'status':       'ok',
        'model_loaded': MODEL_OK,
        'model':        'RandomForest' if MODEL_OK else None,
        'features':     FEATURES,
        'feature_count': len(FEATURES),
    })

@app.route('/predict', methods=['POST'])
def predict():
    if not MODEL_OK:
        return jsonify({'error': 'Model not loaded. Run train.py first.'}), 503

    body = request.get_json(silent=True)
    if not body:
        return jsonify({'error': 'Request body must be JSON'}), 400

    symbol, err = validate_symbol(body.get('symbol', ''))
    if err:
        return jsonify({'error': err}), 400

    try:
        df = safe_download(symbol)
        used_symbol = symbol

        if df.empty or len(df) < 30:
            df = safe_download(f"{symbol}.NS")
            used_symbol = f"{symbol}.NS"

        if df.empty:
            return jsonify({'error': f'No data found for {symbol}', 'hint': 'Indian stocks need .NS suffix'}), 404
        if len(df) < 30:
            return jsonify({'error': f'Not enough data for {symbol}'}), 422

        df = compute_features(df)
        df = df.dropna(subset=FEATURES)

        if df.empty:
            return jsonify({'error': 'Could not compute features'}), 422

        latest     = df[FEATURES].iloc[-1:].values
        proba      = model.predict_proba(latest)[0]
        prediction = int(model.predict(latest)[0])
        confidence = round(float(max(proba)) * 100, 1)

        # Stage 5: include new feature values in response
        feature_vals = dict(zip(FEATURES, latest[0].tolist()))

        return jsonify({
            'ml_recommendation': LABELS[prediction],
            'confidence':        confidence,
            'probabilities': {
                'SELL': round(float(proba[0]) * 100, 1),
                'HOLD': round(float(proba[1]) * 100, 1),
                'BUY':  round(float(proba[2]) * 100, 1),
            },
            'symbol_used':   used_symbol,
            'features_used': feature_vals,
            # Stage 5: expose new indicators separately for UI display
            'indicators': {
                'adx':        round(float(feature_vals.get('adx', 0)), 1),
                'obv_change': round(float(feature_vals.get('obv_change', 0)) * 100, 2),
                'atr_pct':    round(float(feature_vals.get('atr_pct', 0)) * 100, 2),
            },
        })

    except Exception as e:
        return jsonify({'error': f'Prediction failed: {str(e)}'}), 500

@app.errorhandler(404)
def not_found(e):
    return jsonify({'error': 'Endpoint not found'}), 404

@app.errorhandler(405)
def method_not_allowed(e):
    return jsonify({'error': 'Method not allowed'}), 405

@app.errorhandler(500)
def internal_error(e):
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    print("ML service starting on http://localhost:5002")
    app.run(port=5002, debug=False)