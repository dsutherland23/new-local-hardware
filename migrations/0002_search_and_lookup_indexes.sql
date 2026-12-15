-- Search performance (trigram indexes for ILIKE partial matching) and lookup indexes
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON products USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_sku_trgm ON products USING GIN (sku gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_keywords_trgm ON products USING GIN (keywords gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_published_popularity ON products (popularity_score DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS idx_orders_customer_email ON orders (LOWER(customer_email));
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON cart_items (cart_id);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens (user_id);
