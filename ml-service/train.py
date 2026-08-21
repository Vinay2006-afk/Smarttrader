import yfinance as yf
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report
import joblib

# ── Feature engineering ────────────────────────────────────────────────────────
def compute_features(df):
    df = df.copy()

    # Squeeze to 1D — newer yfinance returns MultiIndex (2D) columns
    close  = df['Close'].squeeze()
    high   = df['High'].squeeze()
    low    = df['Low'].squeeze()
    volume = df['Volume'].squeeze()

    # ── Existing 7 features ───────────────────────────────────────────────────

    # RSI (14-period)
    delta = close.diff()
    gain  = delta.clip(lower=0).rolling(14).mean()
    loss  = (-delta.clip(upper=0)).rolling(14).mean()
    df['rsi'] = 100 - (100 / (1 + gain / loss))

    # MACD and signal line
    ema12 = close.ewm(span=12).mean()
    ema26 = close.ewm(span=26).mean()
    df['macd']        = ema12 - ema26
    df['macd_signal'] = df['macd'].ewm(span=9).mean()

    # Price momentum
    df['momentum_5']  = close.pct_change(5)
    df['momentum_10'] = close.pct_change(10)

    # Volume change
    df['vol_change'] = volume.pct_change()

    # Bollinger Band position
    sma20 = close.rolling(20).mean()
    std20 = close.rolling(20).std()
    df['bb_position'] = (close - sma20) / (2 * std20 + 1e-9)

    # ── Stage 5: 3 new features ───────────────────────────────────────────────

    # ADX — Average Directional Index (14-period)
    # Measures trend STRENGTH. >25 = strong trend, <20 = weak/sideways.
    # Helps filter out false signals in choppy markets.
    up_move   = high.diff()
    down_move = -low.diff()
    plus_dm   = np.where((up_move > down_move) & (up_move > 0), up_move, 0.0)
    minus_dm  = np.where((down_move > up_move) & (down_move > 0), down_move, 0.0)

    tr = pd.concat([
        high - low,
        (high - close.shift()).abs(),
        (low  - close.shift()).abs(),
    ], axis=1).max(axis=1)

    atr14     = tr.rolling(14).mean()
    plus_di   = 100 * pd.Series(plus_dm,  index=df.index).rolling(14).mean() / (atr14 + 1e-9)
    minus_di  = 100 * pd.Series(minus_dm, index=df.index).rolling(14).mean() / (atr14 + 1e-9)
    dx        = (100 * (plus_di - minus_di).abs() / (plus_di + minus_di + 1e-9))
    df['adx'] = dx.rolling(14).mean()

    # OBV — On Balance Volume
    # Tracks whether big money is flowing IN or OUT.
    # Rising OBV + rising price = confirmed uptrend.
    # Normalised as % change over 10 days so scale is comparable across stocks.
    obv_raw        = (np.sign(close.diff()) * volume).fillna(0).cumsum()
    df['obv_change'] = obv_raw.pct_change(10)

    # ATR — Average True Range (14-period)
    # Measures daily volatility. High = risky, Low = stable.
    # Normalised by close price so it's comparable across stocks.
    df['atr_pct'] = atr14 / (close + 1e-9)

    return df

# ── Label generation ───────────────────────────────────────────────────────────
def make_labels(df, forward_days=5, threshold=0.02):
    close        = df['Close'].squeeze()
    future_price = close.shift(-forward_days)
    pct_change   = (future_price - close) / close
    labels = np.where(pct_change > threshold, 2,
             np.where(pct_change < -threshold, 0, 1))
    return pd.Series(labels, index=df.index)

# ── Train on multiple liquid stocks ───────────────────────────────────────────
SYMBOLS = ['AAPL', 'MSFT', 'GOOGL', 'TSLA', 'AMZN', 'NVDA', 'META', 'NFLX']

# Stage 5: 10 features (7 original + 3 new)
FEATURES = [
    'rsi', 'macd', 'macd_signal', 'momentum_5', 'momentum_10',
    'vol_change', 'bb_position',
    'adx', 'obv_change', 'atr_pct',      # ← NEW
]

all_X, all_y = [], []

for sym in SYMBOLS:
    print(f"Downloading {sym}...")
    df = yf.download(sym, period='5y', interval='1d', auto_adjust=True, progress=False)

    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)

    if len(df) < 100:
        print(f"  Skipping {sym} — not enough data")
        continue

    df = compute_features(df)
    df['label'] = make_labels(df)
    df = df.dropna(subset=FEATURES + ['label'])

    all_X.append(df[FEATURES])
    all_y.append(df['label'])
    print(f"  {len(df)} rows added")

X = pd.concat(all_X)
y = pd.concat(all_y)

print(f"\nTotal samples: {len(X)}")
print(f"Label distribution:\n{y.value_counts().rename({0:'SELL',1:'HOLD',2:'BUY'})}")

# ── Train / test split (time-ordered, no shuffle) ─────────────────────────────
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, shuffle=False
)

# ── Train the model ────────────────────────────────────────────────────────────
print("\nTraining Random Forest with 10 features...")
model = RandomForestClassifier(
    n_estimators=200,
    max_depth=8,
    min_samples_leaf=20,
    class_weight='balanced',   # Stage 5: fix class imbalance (HOLD dominates)
    random_state=42,
    n_jobs=-1
)
model.fit(X_train, y_train)

# ── Evaluate ──────────────────────────────────────────────────────────────────
y_pred = model.predict(X_test)
print(f"\nTest accuracy: {model.score(X_test, y_test):.2%}")
print(classification_report(y_test, y_pred, target_names=['SELL','HOLD','BUY']))

# ── Feature importance ─────────────────────────────────────────────────────────
print("\nFeature importances:")
for feat, imp in sorted(zip(FEATURES, model.feature_importances_), key=lambda x: -x[1]):
    print(f"  {feat:20s}  {imp:.3f}")

# ── Save to disk ───────────────────────────────────────────────────────────────
joblib.dump(model,    'model.pkl')
joblib.dump(FEATURES, 'features.pkl')
print("\n✓ Saved model.pkl and features.pkl")
print(f"✓ Model trained on {len(FEATURES)} features: {FEATURES}")