-- Перелічувані типи
CREATE TYPE user_role AS ENUM ('customer', 'manager', 'admin');
CREATE TYPE service_type AS ENUM ('tour', 'accommodation', 'transfer', 'excursion', 'insurance');
CREATE TYPE booking_status AS ENUM ('new', 'confirmed', 'paid', 'cancelled', 'completed');
CREATE TYPE payment_method_type AS ENUM ('card', 'cash', 'bank_transfer');

-- Клієнти
CREATE TABLE Customers (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    date_of_birth DATE CHECK (date_of_birth <= CURRENT_DATE),
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(100) UNIQUE,
    passport_number VARCHAR(20)
);

-- Користувачі
CREATE TABLE Users (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER UNIQUE,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'customer',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (customer_id) REFERENCES Customers (id) ON DELETE CASCADE,
    CHECK (role <> 'customer' OR customer_id IS NOT NULL)
);

-- Напрямки
CREATE TABLE Destinations (
    id SERIAL PRIMARY KEY,
    country VARCHAR(100) NOT NULL,
    city VARCHAR(100) NOT NULL,
    description TEXT,
    UNIQUE (country, city)
);

-- Постачальники
CREATE TABLE Providers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    contact_person VARCHAR(100),
    phone VARCHAR(20),
    email VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE
);

-- Послуги
CREATE TABLE Services (
    id SERIAL PRIMARY KEY,
    destination_id INTEGER NOT NULL,
    provider_id INTEGER NOT NULL,
    name VARCHAR(100) NOT NULL,
    service_type service_type NOT NULL,
    description TEXT,
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    start_date DATE,
    end_date DATE,
    total_seats INTEGER NOT NULL CHECK (total_seats >= 0),
    available_seats INTEGER NOT NULL CHECK (available_seats >= 0),
    is_active BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (destination_id) REFERENCES Destinations (id) ON DELETE RESTRICT,
    FOREIGN KEY (provider_id) REFERENCES Providers (id) ON DELETE RESTRICT,
    CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
    CHECK (available_seats <= total_seats)
);

-- Бронювання
CREATE TABLE Bookings (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    manager_id INTEGER,
    status booking_status NOT NULL DEFAULT 'new',
    total_price NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (total_price >= 0),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES Customers (id) ON DELETE RESTRICT,
    FOREIGN KEY (manager_id) REFERENCES Users (id) ON DELETE SET NULL
);

-- Позиції бронювання
CREATE TABLE BookingItems (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    persons_count INTEGER NOT NULL CHECK (persons_count > 0),
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
    item_price NUMERIC(10,2) NOT NULL CHECK (item_price >= 0),
    FOREIGN KEY (booking_id) REFERENCES Bookings (id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES Services (id) ON DELETE RESTRICT,
    UNIQUE (booking_id, service_id)
);

-- Платежі
CREATE TABLE Payments (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER NOT NULL,
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    payment_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    payment_method payment_method_type NOT NULL,
    FOREIGN KEY (booking_id) REFERENCES Bookings (id) ON DELETE RESTRICT
);

-- Відгуки
CREATE TABLE Reviews (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES Customers (id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES Services (id) ON DELETE CASCADE,
    UNIQUE (customer_id, service_id)
);

-- Індекси
CREATE INDEX idx_services_destination ON Services (destination_id);
CREATE INDEX idx_services_type ON Services (service_type);
CREATE INDEX idx_services_start_date ON Services (start_date);
CREATE INDEX idx_bookings_customer ON Bookings (customer_id);
CREATE INDEX idx_bookings_status ON Bookings (status);
CREATE INDEX idx_items_service ON BookingItems (service_id);
CREATE INDEX idx_payments_booking ON Payments (booking_id);
CREATE INDEX idx_reviews_service ON Reviews (service_id);

-- Тригер 1: контроль місць і розрахунок ціни позиції
CREATE OR REPLACE FUNCTION fn_item_before_insert() RETURNS TRIGGER AS $$
DECLARE
    v_price NUMERIC(10,2);
    v_seats INTEGER;
    v_active BOOLEAN;
BEGIN
    SELECT price, available_seats, is_active
      INTO v_price, v_seats, v_active
      FROM Services WHERE id = NEW.service_id FOR UPDATE;

    IF NOT FOUND OR v_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Послуга недоступна для бронювання';
    END IF;
    IF v_seats < NEW.persons_count THEN
        RAISE EXCEPTION 'Недостатньо вільних місць: залишилось %', v_seats;
    END IF;

    UPDATE Services
       SET available_seats = available_seats - NEW.persons_count
     WHERE id = NEW.service_id;

    NEW.unit_price := v_price;
    NEW.item_price := v_price * NEW.persons_count;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_item_before_insert
BEFORE INSERT ON BookingItems
FOR EACH ROW EXECUTE FUNCTION fn_item_before_insert();

-- Тригер 2: перерахунок загальної вартості бронювання
CREATE OR REPLACE FUNCTION fn_item_after_insert() RETURNS TRIGGER AS $$
BEGIN
    UPDATE Bookings
       SET total_price = (SELECT COALESCE(SUM(item_price), 0)
                            FROM BookingItems WHERE booking_id = NEW.booking_id)
     WHERE id = NEW.booking_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_item_after_insert
AFTER INSERT ON BookingItems
FOR EACH ROW EXECUTE FUNCTION fn_item_after_insert();

-- Тригер 3: контроль змін статусу та дата оновлення
CREATE OR REPLACE FUNCTION fn_booking_before_update() RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IN ('cancelled', 'completed') AND NEW.status <> OLD.status THEN
        RAISE EXCEPTION 'Змінити статус %-бронювання неможливо', OLD.status;
    END IF;
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_booking_before_update
BEFORE UPDATE ON Bookings
FOR EACH ROW EXECUTE FUNCTION fn_booking_before_update();

-- Тригер 4: повернення місць при скасуванні
CREATE OR REPLACE FUNCTION fn_booking_cancel() RETURNS TRIGGER AS $$
BEGIN
    UPDATE Services s
       SET available_seats = s.available_seats + bi.persons_count
      FROM BookingItems bi
     WHERE bi.booking_id = NEW.id AND s.id = bi.service_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_booking_cancel
AFTER UPDATE OF status ON Bookings
FOR EACH ROW
WHEN (OLD.status <> 'cancelled' AND NEW.status = 'cancelled')
EXECUTE FUNCTION fn_booking_cancel();

-- Тригер 5: перевірка платежу
CREATE OR REPLACE FUNCTION fn_payment_before_insert() RETURNS TRIGGER AS $$
DECLARE
    v_total NUMERIC(10,2);
    v_status booking_status;
    v_paid NUMERIC(10,2);
BEGIN
    SELECT total_price, status INTO v_total, v_status
      FROM Bookings WHERE id = NEW.booking_id FOR UPDATE;

    IF v_status IN ('cancelled', 'completed') THEN
        RAISE EXCEPTION 'Бронювання зі статусом % не приймає платежі', v_status;
    END IF;

    SELECT COALESCE(SUM(amount), 0) INTO v_paid
      FROM Payments WHERE booking_id = NEW.booking_id;

    IF v_paid + NEW.amount > v_total THEN
        RAISE EXCEPTION 'Сума платежів перевищує вартість бронювання';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payment_before_insert
BEFORE INSERT ON Payments
FOR EACH ROW EXECUTE FUNCTION fn_payment_before_insert();

-- Тригер 6: автоматичний статус «оплачене»
CREATE OR REPLACE FUNCTION fn_payment_after_insert() RETURNS TRIGGER AS $$
BEGIN
    UPDATE Bookings b
       SET status = 'paid'
     WHERE b.id = NEW.booking_id
       AND b.status IN ('new', 'confirmed')
       AND (SELECT SUM(amount) FROM Payments WHERE booking_id = b.id) = b.total_price;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payment_after_insert
AFTER INSERT ON Payments
FOR EACH ROW EXECUTE FUNCTION fn_payment_after_insert();

-- Тригер 7: відгук лише після завершеного бронювання
CREATE OR REPLACE FUNCTION fn_review_before_insert() RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM Bookings b
          JOIN BookingItems bi ON bi.booking_id = b.id
         WHERE b.customer_id = NEW.customer_id
           AND bi.service_id = NEW.service_id
           AND b.status = 'completed'
    ) THEN
        RAISE EXCEPTION 'Відгук можливий лише після завершеного бронювання';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_review_before_insert
BEFORE INSERT ON Reviews
FOR EACH ROW EXECUTE FUNCTION fn_review_before_insert();

-- Представлення: стан розрахунків за бронюваннями
CREATE VIEW v_booking_balance AS
SELECT b.id AS booking_id,
       c.first_name || ' ' || c.last_name AS customer,
       b.status,
       b.total_price,
       COALESCE(SUM(p.amount), 0) AS paid_amount,
       b.total_price - COALESCE(SUM(p.amount), 0) AS balance
  FROM Bookings b
  JOIN Customers c ON c.id = b.customer_id
  LEFT JOIN Payments p ON p.booking_id = b.id
 GROUP BY b.id, c.first_name, c.last_name, b.status, b.total_price;

 -- Початкові дані: адміністратор і менеджер
INSERT INTO Users (username, password_hash, role, customer_id)
VALUES ('admin', 'scrypt:32768:8:1$cg7OBkICDb4t5dyA$e5294f3805e4adb8d0ac0dc974ea714b5653fd9fc711249c66d9606ab97b6fe9770041c55c9422f46aa7591ada33038a7bc801be3897061c3d9431b65132b407', 'admin', NULL),
       ('manager', 'scrypt:32768:8:1$KNgtx5ZH1aUod3gY$1108209d1fd62c7442ad6f7f634bb46e23c8c6ff6b32672fe325f54ee166e3fcb26dddcc8f4eba64bf975ede4d498494799b913bbe950c2fe9aff0f971504153', 'manager', NULL);