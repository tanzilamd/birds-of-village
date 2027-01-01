-- Birds of Village: base schema
--
-- Conventions used in every table
--   * Money is whole Bangladeshi Taka, stored as INTEGER. There are no fractions anywhere.
--   * Times are Unix epoch milliseconds (UTC), stored as INTEGER.
--   * Booleans are INTEGER 0 or 1.
--   * `_bn` columns are the Bengali text customers see first. `_en` columns are optional and
--     fall back to the Bengali text when empty.
--   * Never edit this file after it has been applied to a live database. Add a new numbered file.

-- ---------------------------------------------------------------------------
-- System
-- ---------------------------------------------------------------------------

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL CHECK (json_valid(value)),
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE rate_limits (
  bucket     TEXT NOT NULL,
  window_no  INTEGER NOT NULL,
  hits       INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (bucket, window_no)
);
CREATE INDEX ix_rate_limits_expiry ON rate_limits (expires_at);

-- ---------------------------------------------------------------------------
-- Admin users, sessions and audit trail
-- ---------------------------------------------------------------------------

CREATE TABLE admin_users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'staff')),
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at    INTEGER NOT NULL,
  last_login_at INTEGER
);

CREATE TABLE admin_sessions (
  token_hash   TEXT PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  user_agent   TEXT NOT NULL DEFAULT '',
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX ix_admin_sessions_user ON admin_sessions (user_id);
CREATE INDEX ix_admin_sessions_expiry ON admin_sessions (expires_at);

CREATE TABLE audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES admin_users (id) ON DELETE SET NULL,
  user_name   TEXT NOT NULL DEFAULT '',
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id   TEXT NOT NULL DEFAULT '',
  summary     TEXT NOT NULL DEFAULT '',
  ip          TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL
);
CREATE INDEX ix_audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX ix_audit_logs_entity ON audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Media library. Files live in R2 when the bucket is connected, otherwise in media_blobs.
-- ---------------------------------------------------------------------------

CREATE TABLE media (
  id         TEXT PRIMARY KEY,
  storage    TEXT NOT NULL CHECK (storage IN ('r2', 'd1')),
  ext        TEXT NOT NULL CHECK (ext IN ('webp', 'jpg', 'png')),
  widths     TEXT NOT NULL CHECK (json_valid(widths)),
  width      INTEGER NOT NULL CHECK (width > 0),
  height     INTEGER NOT NULL CHECK (height > 0),
  bytes      INTEGER NOT NULL DEFAULT 0,
  alt        TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  created_by INTEGER REFERENCES admin_users (id) ON DELETE SET NULL
);
CREATE INDEX ix_media_created ON media (created_at DESC);

CREATE TABLE media_blobs (
  key         TEXT PRIMARY KEY,
  media_id    TEXT NOT NULL REFERENCES media (id) ON DELETE CASCADE,
  mime        TEXT NOT NULL,
  data_base64 TEXT NOT NULL
);
CREATE INDEX ix_media_blobs_media ON media_blobs (media_id);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

CREATE TABLE categories (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT NOT NULL UNIQUE,
  name_bn        TEXT NOT NULL,
  name_en        TEXT NOT NULL DEFAULT '',
  description_bn TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  art            TEXT NOT NULL DEFAULT 'seed',
  media_id       TEXT REFERENCES media (id) ON DELETE SET NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  is_visible     INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1))
);

CREATE TABLE species (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT NOT NULL UNIQUE,
  name_bn        TEXT NOT NULL,
  name_en        TEXT NOT NULL DEFAULT '',
  description_bn TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  art            TEXT NOT NULL DEFAULT 'budgie',
  media_id       TEXT REFERENCES media (id) ON DELETE SET NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  is_visible     INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1))
);

-- Shared subject list for guides, blog posts and videos.
CREATE TABLE topics (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT NOT NULL UNIQUE,
  name_bn        TEXT NOT NULL,
  name_en        TEXT NOT NULL DEFAULT '',
  description_bn TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  art            TEXT NOT NULL DEFAULT '',
  media_id       TEXT REFERENCES media (id) ON DELETE SET NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  is_visible     INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1))
);

CREATE TABLE products (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  slug                 TEXT NOT NULL UNIQUE,
  name_bn              TEXT NOT NULL,
  name_en              TEXT NOT NULL DEFAULT '',
  summary_bn           TEXT NOT NULL DEFAULT '',
  summary_en           TEXT NOT NULL DEFAULT '',
  description_bn       TEXT NOT NULL DEFAULT '',
  description_en       TEXT NOT NULL DEFAULT '',
  category_id          INTEGER REFERENCES categories (id) ON DELETE SET NULL,
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_featured          INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  -- These facts are shown to customers only after the owner ticks the matching "verified" box.
  ingredients_bn       TEXT NOT NULL DEFAULT '',
  ingredients_en       TEXT NOT NULL DEFAULT '',
  ingredients_verified INTEGER NOT NULL DEFAULT 0 CHECK (ingredients_verified IN (0, 1)),
  usage_bn             TEXT NOT NULL DEFAULT '',
  usage_en             TEXT NOT NULL DEFAULT '',
  usage_verified       INTEGER NOT NULL DEFAULT 0 CHECK (usage_verified IN (0, 1)),
  species_verified     INTEGER NOT NULL DEFAULT 0 CHECK (species_verified IN (0, 1)),
  seo_title            TEXT NOT NULL DEFAULT '',
  seo_description      TEXT NOT NULL DEFAULT '',
  search_text          TEXT NOT NULL DEFAULT '',
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL,
  published_at         INTEGER
);
CREATE INDEX ix_products_status ON products (status, published_at DESC);
CREATE INDEX ix_products_category ON products (category_id, status);

-- Every product has at least one variant. Price and stock live here, never on the product.
CREATE TABLE product_variants (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id          INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  sku                 TEXT NOT NULL UNIQUE COLLATE NOCASE,
  label_bn            TEXT NOT NULL DEFAULT '',
  label_en            TEXT NOT NULL DEFAULT '',
  price               INTEGER NOT NULL,
  sale_price          INTEGER,
  stock_qty           INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5,
  is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order          INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT price_not_negative CHECK (price >= 0),
  CONSTRAINT sale_price_below_price CHECK (sale_price IS NULL OR (sale_price >= 0 AND sale_price < price)),
  CONSTRAINT stock_not_negative CHECK (stock_qty >= 0),
  CONSTRAINT threshold_not_negative CHECK (low_stock_threshold >= 0)
);
CREATE INDEX ix_variants_product ON product_variants (product_id, sort_order);
CREATE INDEX ix_variants_stock ON product_variants (is_active, stock_qty);

CREATE TABLE product_images (
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  media_id   TEXT NOT NULL REFERENCES media (id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, media_id)
);

CREATE TABLE product_species (
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  species_id INTEGER NOT NULL REFERENCES species (id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, species_id)
);
CREATE INDEX ix_product_species_species ON product_species (species_id);

CREATE TABLE product_related (
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  related_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, related_id),
  CHECK (product_id <> related_id)
);

-- ---------------------------------------------------------------------------
-- Delivery and payment configuration
-- ---------------------------------------------------------------------------

-- fee stays NULL until the owner sets it. Checkout is closed for zones without a fee.
CREATE TABLE delivery_zones (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name_bn    TEXT NOT NULL,
  name_en    TEXT NOT NULL DEFAULT '',
  fee        INTEGER CHECK (fee IS NULL OR fee >= 0),
  free_over  INTEGER CHECK (free_over IS NULL OR free_over > 0),
  note_bn    TEXT NOT NULL DEFAULT '',
  note_en    TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  is_active  INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX ux_delivery_zone_default ON delivery_zones (is_default) WHERE is_default = 1;

CREATE TABLE delivery_zone_districts (
  district TEXT PRIMARY KEY,
  zone_id  INTEGER NOT NULL REFERENCES delivery_zones (id) ON DELETE CASCADE
);

CREATE TABLE payment_methods (
  code               TEXT PRIMARY KEY,
  kind               TEXT NOT NULL CHECK (kind IN ('cod', 'manual', 'gateway')),
  name_bn            TEXT NOT NULL,
  name_en            TEXT NOT NULL DEFAULT '',
  account_number     TEXT NOT NULL DEFAULT '',
  account_type       TEXT NOT NULL DEFAULT '',
  instructions_bn    TEXT NOT NULL DEFAULT '',
  instructions_en    TEXT NOT NULL DEFAULT '',
  requires_reference INTEGER NOT NULL DEFAULT 0 CHECK (requires_reference IN (0, 1)),
  is_enabled         INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0, 1)),
  sort_order         INTEGER NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Customers and orders
-- ---------------------------------------------------------------------------

CREATE TABLE customers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  phone      TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  district   TEXT NOT NULL DEFAULT '',
  address    TEXT NOT NULL DEFAULT '',
  notes      TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE orders (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no           TEXT NOT NULL UNIQUE,
  idempotency_key    TEXT NOT NULL UNIQUE,
  source             TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'admin')),
  locale             TEXT NOT NULL DEFAULT 'bn' CHECK (locale IN ('bn', 'en')),
  status             TEXT NOT NULL DEFAULT 'new'
                     CHECK (status IN ('new', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned')),
  payment_method     TEXT NOT NULL,
  payment_status     TEXT NOT NULL DEFAULT 'unpaid'
                     CHECK (payment_status IN ('unpaid', 'submitted', 'paid', 'rejected', 'refunded')),
  stock_state        TEXT NOT NULL DEFAULT 'deducted' CHECK (stock_state IN ('deducted', 'restored')),
  customer_id        INTEGER REFERENCES customers (id) ON DELETE SET NULL,
  customer_name      TEXT NOT NULL,
  customer_phone     TEXT NOT NULL,
  district           TEXT NOT NULL DEFAULT '',
  area               TEXT NOT NULL DEFAULT '',
  address            TEXT NOT NULL,
  note               TEXT NOT NULL DEFAULT '',
  subtotal           INTEGER NOT NULL CHECK (subtotal >= 0),
  discount           INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  delivery_fee       INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total              INTEGER NOT NULL,
  delivery_zone_name TEXT NOT NULL DEFAULT '',
  courier_name       TEXT NOT NULL DEFAULT '',
  tracking_code      TEXT NOT NULL DEFAULT '',
  delivery_note      TEXT NOT NULL DEFAULT '',
  close_reason       TEXT NOT NULL DEFAULT '',
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  confirmed_at       INTEGER,
  shipped_at         INTEGER,
  delivered_at       INTEGER,
  closed_at          INTEGER,
  CONSTRAINT total_matches_parts CHECK (total = subtotal - discount + delivery_fee AND total >= 0)
);
CREATE INDEX ix_orders_status ON orders (status, created_at DESC);
CREATE INDEX ix_orders_created ON orders (created_at DESC);
CREATE INDEX ix_orders_phone ON orders (customer_phone);
CREATE INDEX ix_orders_customer ON orders (customer_id);
CREATE INDEX ix_orders_delivered ON orders (delivered_at);
CREATE INDEX ix_orders_payment ON orders (payment_status, created_at DESC);

-- Names, prices and SKUs are copied here so old orders never change when the catalogue does.
CREATE TABLE order_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id    INTEGER REFERENCES products (id) ON DELETE SET NULL,
  variant_id    INTEGER REFERENCES product_variants (id) ON DELETE SET NULL,
  product_name  TEXT NOT NULL,
  variant_label TEXT NOT NULL DEFAULT '',
  sku           TEXT NOT NULL DEFAULT '',
  unit_price    INTEGER NOT NULL CHECK (unit_price >= 0),
  qty           INTEGER NOT NULL CHECK (qty > 0),
  line_total    INTEGER NOT NULL,
  CONSTRAINT line_total_matches CHECK (line_total = unit_price * qty)
);
CREATE INDEX ix_order_items_order ON order_items (order_id);
CREATE INDEX ix_order_items_product ON order_items (product_id);

CREATE TABLE order_events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN ('status', 'payment', 'courier', 'note', 'edit')),
  from_status   TEXT NOT NULL DEFAULT '',
  to_status     TEXT NOT NULL DEFAULT '',
  message       TEXT NOT NULL DEFAULT '',
  is_public     INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  admin_user_id INTEGER REFERENCES admin_users (id) ON DELETE SET NULL,
  actor_name    TEXT NOT NULL DEFAULT '',
  created_at    INTEGER NOT NULL
);
CREATE INDEX ix_order_events_order ON order_events (order_id, id);

CREATE TABLE order_payments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  method        TEXT NOT NULL,
  amount        INTEGER NOT NULL CHECK (amount >= 0),
  sender_number TEXT NOT NULL DEFAULT '',
  reference     TEXT,
  status        TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'verified', 'rejected')),
  review_note   TEXT NOT NULL DEFAULT '',
  reviewed_by   INTEGER REFERENCES admin_users (id) ON DELETE SET NULL,
  reviewed_at   INTEGER,
  created_at    INTEGER NOT NULL
);
CREATE INDEX ix_order_payments_order ON order_payments (order_id);
CREATE INDEX ix_order_payments_status ON order_payments (status, created_at);
-- One transaction ID can back only one live payment, so it cannot be reused for a second order.
CREATE UNIQUE INDEX ux_order_payments_reference ON order_payments (method, reference)
  WHERE reference IS NOT NULL AND status <> 'rejected';

-- Which browser may open which order. The cookie holds a random token, the table holds its hash.
CREATE TABLE order_access (
  token_hash TEXT NOT NULL,
  order_id   INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (token_hash, order_id)
);
CREATE INDEX ix_order_access_expiry ON order_access (expires_at);

CREATE TABLE inventory_movements (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  variant_id    INTEGER NOT NULL REFERENCES product_variants (id) ON DELETE CASCADE,
  delta         INTEGER NOT NULL CHECK (delta <> 0),
  balance_after INTEGER NOT NULL,
  reason        TEXT NOT NULL CHECK (reason IN ('initial', 'restock', 'sale', 'cancel_restore', 'return_restore', 'damage', 'correction', 'import')),
  note          TEXT NOT NULL DEFAULT '',
  order_id      INTEGER REFERENCES orders (id) ON DELETE SET NULL,
  admin_user_id INTEGER REFERENCES admin_users (id) ON DELETE SET NULL,
  created_at    INTEGER NOT NULL
);
CREATE INDEX ix_inventory_variant ON inventory_movements (variant_id, id DESC);
CREATE INDEX ix_inventory_created ON inventory_movements (created_at DESC);
-- The database itself refuses to deduct or restore the same order line twice.
CREATE UNIQUE INDEX ux_inventory_once_per_order ON inventory_movements (order_id, variant_id, reason)
  WHERE order_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------

CREATE TABLE articles (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  kind            TEXT NOT NULL DEFAULT 'guide' CHECK (kind IN ('guide', 'blog')),
  slug            TEXT NOT NULL UNIQUE,
  title_bn        TEXT NOT NULL,
  title_en        TEXT NOT NULL DEFAULT '',
  excerpt_bn      TEXT NOT NULL DEFAULT '',
  excerpt_en      TEXT NOT NULL DEFAULT '',
  body_bn         TEXT NOT NULL DEFAULT '',
  body_en         TEXT NOT NULL DEFAULT '',
  topic_id        INTEGER REFERENCES topics (id) ON DELETE SET NULL,
  media_id        TEXT REFERENCES media (id) ON DELETE SET NULL,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  review_status   TEXT NOT NULL DEFAULT 'needs_review' CHECK (review_status IN ('needs_review', 'owner_reviewed', 'vet_reviewed')),
  sources         TEXT NOT NULL DEFAULT '',
  seo_title       TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  search_text     TEXT NOT NULL DEFAULT '',
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  published_at    INTEGER
);
CREATE INDEX ix_articles_list ON articles (kind, status, published_at DESC);

CREATE TABLE videos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  youtube_id     TEXT NOT NULL UNIQUE,
  title_bn       TEXT NOT NULL,
  title_en       TEXT NOT NULL DEFAULT '',
  description_bn TEXT NOT NULL DEFAULT '',
  topic_id       INTEGER REFERENCES topics (id) ON DELETE SET NULL,
  is_featured    INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  is_visible     INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1)),
  source         TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'api')),
  search_text    TEXT NOT NULL DEFAULT '',
  published_at   INTEGER NOT NULL,
  created_at     INTEGER NOT NULL
);
CREATE INDEX ix_videos_list ON videos (is_visible, published_at DESC);

CREATE TABLE product_videos (
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  video_id   INTEGER NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, video_id)
);
CREATE INDEX ix_product_videos_video ON product_videos (video_id);

CREATE TABLE article_products (
  article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, product_id)
);
CREATE INDEX ix_article_products_product ON article_products (product_id);

CREATE TABLE article_videos (
  article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  video_id   INTEGER NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, video_id)
);
CREATE INDEX ix_article_videos_video ON article_videos (video_id);

CREATE TABLE faqs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  question_bn  TEXT NOT NULL,
  question_en  TEXT NOT NULL DEFAULT '',
  answer_bn    TEXT NOT NULL,
  answer_en    TEXT NOT NULL DEFAULT '',
  show_on_home INTEGER NOT NULL DEFAULT 0 CHECK (show_on_home IN (0, 1)),
  is_visible   INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1)),
  sort_order   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE pages (
  slug         TEXT PRIMARY KEY,
  title_bn     TEXT NOT NULL,
  title_en     TEXT NOT NULL DEFAULT '',
  body_bn      TEXT NOT NULL DEFAULT '',
  body_en      TEXT NOT NULL DEFAULT '',
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0, 1)),
  owner_note   TEXT NOT NULL DEFAULT '',
  sort_order   INTEGER NOT NULL DEFAULT 0,
  updated_at   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE banners (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title_bn    TEXT NOT NULL,
  title_en    TEXT NOT NULL DEFAULT '',
  text_bn     TEXT NOT NULL DEFAULT '',
  text_en     TEXT NOT NULL DEFAULT '',
  button_bn   TEXT NOT NULL DEFAULT '',
  button_en   TEXT NOT NULL DEFAULT '',
  href        TEXT NOT NULL DEFAULT '',
  media_id    TEXT REFERENCES media (id) ON DELETE SET NULL,
  tone        TEXT NOT NULL DEFAULT 'millet' CHECK (tone IN ('millet', 'leaf', 'coral', 'sky')),
  starts_at   INTEGER,
  ends_at     INTEGER,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE announcements (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  message_bn TEXT NOT NULL,
  message_en TEXT NOT NULL DEFAULT '',
  href       TEXT NOT NULL DEFAULT '',
  starts_at  INTEGER,
  ends_at    INTEGER,
  is_active  INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE home_sections (
  type        TEXT PRIMARY KEY,
  title_bn    TEXT NOT NULL DEFAULT '',
  title_en    TEXT NOT NULL DEFAULT '',
  text_bn     TEXT NOT NULL DEFAULT '',
  text_en     TEXT NOT NULL DEFAULT '',
  is_visible  INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1)),
  item_limit  INTEGER NOT NULL DEFAULT 4 CHECK (item_limit BETWEEN 1 AND 12),
  sort_order  INTEGER NOT NULL DEFAULT 0
);

-- A review always belongs to a real delivered order line, so invented reviews cannot be entered.
CREATE TABLE reviews (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id    INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  order_id      INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at    INTEGER NOT NULL,
  UNIQUE (order_id, product_id)
);
CREATE INDEX ix_reviews_product ON reviews (product_id, status);

CREATE TABLE message_templates (
  code       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  body       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Notifications. Each row in notifications can be delivered through several channels.
-- ---------------------------------------------------------------------------

CREATE TABLE notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  link       TEXT NOT NULL DEFAULT '',
  read_at    INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX ix_notifications_unread ON notifications (read_at, id DESC);

CREATE TABLE notification_deliveries (
  notification_id INTEGER NOT NULL REFERENCES notifications (id) ON DELETE CASCADE,
  channel         TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  last_error      TEXT NOT NULL DEFAULT '',
  updated_at      INTEGER NOT NULL,
  PRIMARY KEY (notification_id, channel)
);
CREATE INDEX ix_notification_deliveries_status ON notification_deliveries (status, attempts);
