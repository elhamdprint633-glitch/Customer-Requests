CREATE TABLE IF NOT EXISTS portal_catalog (
  id INTEGER PRIMARY KEY CHECK(id=1),
  data TEXT NOT NULL CHECK(json_valid(data))
);
CREATE TABLE IF NOT EXISTS portal_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  stamp TEXT NOT NULL,
  version INTEGER NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data)),
  removed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS portal_changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES portal_orders(id)
);
CREATE TRIGGER IF NOT EXISTS orders_created AFTER INSERT ON portal_orders
BEGIN
  INSERT INTO portal_changes(order_id) VALUES (NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS orders_changed AFTER UPDATE ON portal_orders
BEGIN
  INSERT INTO portal_changes(order_id) VALUES (NEW.id);
END;
