-- 1) Клієнти (Customers)
INSERT INTO Customers (first_name, last_name, phone, email)
SELECT * FROM (VALUES
    ('Олександр', 'Мельник', '+380501234567', 'oleksandr@example.com'),
    ('Марія',     'Коваль',  '+380672345678', 'mariia@example.com'),
    ('Андрій',    'Бондар',  '+380933456789', 'andrii@example.com')
) AS v(first_name, last_name, phone, email)
WHERE NOT EXISTS (SELECT 1 FROM Customers WHERE email = v.email);

-- 2) Користувачі (Users) з демо-хешами
INSERT INTO Users (username, password_hash, role, customer_id, is_active)
SELECT v.username, v.password_hash, v.role::user_role, NULL, TRUE
FROM (VALUES
    ('admin',   'scrypt:32768:8:1$cg7OBkICDb4t5dyA$e5294f3805e4adb8d0ac0dc974ea714b5653fd9fc711249c66d9606ab97b6fe9770041c55c9422f46aa7591ada33038a7bc801be3897061c3d9431b65132b407', 'admin'),
    ('manager', 'scrypt:32768:8:1$KNgtx5ZH1aUod3gY$1108209d1fd62c7442ad6f7f634bb46e23c8c6ff6b32672fe325f54ee166e3fcb26dddcc8f4eba64bf975ede4d498494799b913bbe950c2fe9aff0f971504153', 'manager')
) AS v(username, password_hash, role)
WHERE NOT EXISTS (SELECT 1 FROM Users WHERE username = v.username);

INSERT INTO Users (username, password_hash, role, customer_id, is_active)
SELECT v.username, v.password_hash, 'customer'::user_role, c.id, TRUE
FROM (VALUES
    ('customer1', 'scrypt:32768:8:1$udUNINuBahJUg8N2$dcd81a364af8f0b91bed59d7de21e8f02a2d975b533bee5531d016fe6101b31492ee8f0504489a596062d9f51ea5ad95032a0d3e61965aec23696001b310fa59', 'Олександр', 'Мельник'),
    ('customer2', 'scrypt:32768:8:1$udUNINuBahJUg8N2$dcd81a364af8f0b91bed59d7de21e8f02a2d975b533bee5531d016fe6101b31492ee8f0504489a596062d9f51ea5ad95032a0d3e61965aec23696001b310fa59', 'Марія',     'Коваль')
) AS v(username, password_hash, first_name, last_name)
JOIN Customers c ON c.first_name = v.first_name AND c.last_name = v.last_name
WHERE NOT EXISTS (SELECT 1 FROM Users WHERE username = v.username);

-- 3) Напрямки (Destinations): 9 країн/міст
INSERT INTO Destinations (country, city, description)
SELECT * FROM (VALUES
    ('Україна', 'Львів', 'Історичне місто Західної України'),
    ('Україна', 'Одеса', 'Місто на березі Чорного моря'),
    ('Україна', 'Карпати', 'Гірський регіон Закарпаття'),
    ('Туреччина', 'Стамбул', 'Місто між двома континентами'),
    ('Єгипет', 'Хургада', 'Курорт на Червоному морі'),
    ('Італія', 'Рим', 'Вічне місто'),
    ('Франція', 'Париж', 'Місто світла'),
    ('Іспанія', 'Барселона', 'Каталонська столиця'),
    ('Греція', 'Афіни', 'Колиска демократії')
) AS v(country, city, description)
WHERE NOT EXISTS (SELECT 1 FROM Destinations WHERE country = v.country AND city = v.city);

-- 4) Постачальники (Providers): 6
INSERT INTO Providers (name, contact_person, phone, email, is_active)
SELECT * FROM (VALUES
    ('ТурОператор Карпати', 'Іван Петренко', '+380671111111', 'info@karpaty.ua', TRUE),
    ('МореТур', 'Олена Савченко', '+380672222222', 'booking@moretour.ua', TRUE),
    ('Екскурсії Львів', 'Тарас Шевчик', '+380933333333', 'tours@lviv.ua', TRUE),
    ('FlyTravel', 'Наталія Кравчук', '+380504444444', 'sales@flytravel.ua', TRUE),
    ('Страхування Плюс', 'Дмитро Іваненко', '+380955555555', 'insure@insuranceplus.ua', TRUE),
    ('TransferGo', 'Сергій Мазур', '+380664444444', 'dispatch@transfergo.ua', TRUE)
) AS v(name, contact_person, phone, email, is_active)
WHERE NOT EXISTS (SELECT 1 FROM Providers WHERE name = v.name);

-- 5) Послуги (Services): 27, усі 5 типів, дати в майбутньому
INSERT INTO Services (destination_id, provider_id, name, service_type, description, price, start_date, end_date, total_seats, available_seats, is_active)
SELECT d.id, p.id, v.name, v.service_type::service_type, v.description, v.price,
       v.start_date, v.end_date, v.total_seats, v.available_seats, TRUE
FROM (VALUES
    ('Екскурсія Львівським передмістям', 'tour', 'Львів', 'Пішохідна екскурсія історичним центром', 650.00, CURRENT_DATE + 7,  CURRENT_DATE + 8,  20, 15),
    ('Гурівка спа-відпочинок',           'accommodation', 'Карпати', 'Дворазове харчування, басейн', 3200.00, CURRENT_DATE + 14, CURRENT_DATE + 16, 10, 8),
    ('Трансфер Львів аеропорт',          'transfer', 'Львів', 'Комфортабельний мікроавтобус', 450.00, CURRENT_DATE + 1, CURRENT_DATE + 1, 15, 12),
    ('Морська прогулянка',               'tour', 'Одеса', 'Яхта вздовж узбережжя', 1800.00, CURRENT_DATE + 10, CURRENT_DATE + 11, 12, 10),
    ('Готель Арка',                      'accommodation', 'Одеса', 'Номер люкс, сніданок', 5200.00, CURRENT_DATE + 20, CURRENT_DATE + 23, 8, 6),
    ('Гірський похід',                   'tour', 'Карпати', 'Двохденний трек', 3500.00, CURRENT_DATE + 12, CURRENT_DATE + 14, 15, 10),
    ('Тур Стамбул на 5 днів',            'tour', 'Стамбул', '4 ночі, харчування', 28000.00, CURRENT_DATE + 25, CURRENT_DATE + 30, 20, 12),
    ('Страхування подорожі',             'insurance', 'Львів', 'Медичне страхування туристів', 700.00, CURRENT_DATE + 1, CURRENT_DATE + 30, 100, 90),
    ('Екскурсія Колізеєм',               'excursion', 'Рим', 'Екскурсія Колізеєм та Форумом', 1800.00, CURRENT_DATE + 18, CURRENT_DATE + 18, 16, 14),
    ('Трансфер Париж аеропорт',          'transfer', 'Париж', 'Перевезення до аеропорту', 2000.00, CURRENT_DATE + 20, CURRENT_DATE + 20, 6, 6),
    ('Готель Рим центр',                 'accommodation', 'Рим', 'Центральний номер', 9000.00, CURRENT_DATE + 18, CURRENT_DATE + 21, 8, 8),
    ('Екскурсія Барселона',              'excursion', 'Барселона', 'Саґрада Фамілія та Готичний квартал', 1600.00, CURRENT_DATE + 22, CURRENT_DATE + 22, 18, 18),
    ('Тур Хургада',                      'tour', 'Хургада', 'Відпочинок біля моря', 24000.00, CURRENT_DATE + 30, CURRENT_DATE + 37, 12, 12),
    ('Страхування візи',                 'insurance', 'Стамбул', 'Страхування для візи', 450.00, CURRENT_DATE + 1, CURRENT_DATE + 60, 100, 100),
    ('Трансфер Карпати',                 'transfer', 'Карпати', 'Трансфер до гірських підйомів', 1200.00, CURRENT_DATE + 12, CURRENT_DATE + 14, 10, 10),
    ('Готель Стамбул',                   'accommodation', 'Стамбул', 'Номер з видом на Босфор', 15000.00, CURRENT_DATE + 25, CURRENT_DATE + 30, 8, 8),
    ('Екскурсія Афінами',                'excursion', 'Афіни', 'Акрополь та музеї', 1600.00, CURRENT_DATE + 26, CURRENT_DATE + 26, 16, 16),
    ('Тур Франція',                      'tour', 'Париж', 'Париж і Луара', 32000.00, CURRENT_DATE + 28, CURRENT_DATE + 34, 10, 10),
    ('Готель Барселона',                 'accommodation', 'Барселона', 'Номер на пляжній вулиці', 10500.00, CURRENT_DATE + 22, CURRENT_DATE + 25, 8, 8),
    ('Страхування багажу',               'insurance', 'Одеса', 'Розширене страхування багажу', 250.00, CURRENT_DATE + 1, CURRENT_DATE + 45, 100, 100),
    ('Екскурсія Одесою',                 'excursion', 'Одеса', 'Прогулянка міськими пам’ятками', 800.00, CURRENT_DATE + 10, CURRENT_DATE + 10, 20, 20),
    ('Трансфер Рим',                     'transfer', 'Рим', 'Трансфер між готелями', 450.00, CURRENT_DATE + 18, CURRENT_DATE + 21, 12, 12),
    ('Тур Афіни',                        'tour', 'Афіни', 'Афіни і острів Егіна', 18000.00, CURRENT_DATE + 26, CURRENT_DATE + 29, 12, 12),
    ('Готель Париж',                     'accommodation', 'Париж', 'Номер у центрі', 15000.00, CURRENT_DATE + 28, CURRENT_DATE + 31, 6, 6),
    ('Екскурсія Львовом',                'excursion', 'Львів', 'Оглядова екскурсія', 650.00, CURRENT_DATE + 5, CURRENT_DATE + 5, 20, 20),
    ('Страхування спорт',                'insurance', 'Карпати', 'Страхування активного відпочинку', 600.00, CURRENT_DATE + 12, CURRENT_DATE + 14, 100, 100),
    ('Трансфер Барселона',               'transfer', 'Барселона', 'Трансфер до пляжу', 500.00, CURRENT_DATE + 22, CURRENT_DATE + 22, 10, 10)
) AS v(name, service_type, city, description, price, start_date, end_date, total_seats, available_seats)
JOIN Destinations d ON d.city = v.city
CROSS JOIN LATERAL (SELECT id FROM Providers ORDER BY id LIMIT 1) p
WHERE NOT EXISTS (SELECT 1 FROM Services WHERE name = v.name);

-- 6) Демо-бронювання у різних статусах через тригери, повторювані за comment.
WITH cust AS (SELECT id FROM Customers WHERE email = 'oleksandr@example.com'),
     mgr AS (SELECT id FROM Users WHERE username = 'manager'),
     svc AS (SELECT id FROM Services WHERE name = 'Екскурсія Львівським передмістям')
INSERT INTO Bookings (customer_id, manager_id, status, comment)
SELECT cust.id, mgr.id, 'new', 'SEED_DEMO_NEW'
FROM cust, mgr
WHERE NOT EXISTS (SELECT 1 FROM Bookings WHERE comment = 'SEED_DEMO_NEW');

INSERT INTO BookingItems (booking_id, service_id, persons_count, unit_price, item_price)
SELECT b.id, s.id, 1, 0, 0
FROM Bookings b JOIN Services s ON s.name = 'Екскурсія Львівським передмістям'
WHERE b.comment = 'SEED_DEMO_NEW'
  AND NOT EXISTS (SELECT 1 FROM BookingItems bi WHERE bi.booking_id = b.id AND bi.service_id = s.id);

WITH cust AS (SELECT id FROM Customers WHERE email = 'mariia@example.com'),
     mgr AS (SELECT id FROM Users WHERE username = 'manager')
INSERT INTO Bookings (customer_id, manager_id, status, comment)
SELECT cust.id, mgr.id, 'confirmed', 'SEED_DEMO_CONFIRMED'
FROM cust, mgr
WHERE NOT EXISTS (SELECT 1 FROM Bookings WHERE comment = 'SEED_DEMO_CONFIRMED');

INSERT INTO BookingItems (booking_id, service_id, persons_count, unit_price, item_price)
SELECT b.id, s.id, 1, 0, 0
FROM Bookings b JOIN Services s ON s.name = 'Готель Арка'
WHERE b.comment = 'SEED_DEMO_CONFIRMED'
  AND NOT EXISTS (SELECT 1 FROM BookingItems bi WHERE bi.booking_id = b.id AND bi.service_id = s.id);

WITH cust AS (SELECT id FROM Customers WHERE email = 'oleksandr@example.com'),
     mgr AS (SELECT id FROM Users WHERE username = 'manager')
INSERT INTO Bookings (customer_id, manager_id, status, comment)
SELECT cust.id, mgr.id, 'new', 'SEED_DEMO_PARTIAL'
FROM cust, mgr
WHERE NOT EXISTS (SELECT 1 FROM Bookings WHERE comment = 'SEED_DEMO_PARTIAL');

INSERT INTO BookingItems (booking_id, service_id, persons_count, unit_price, item_price)
SELECT b.id, s.id, 1, 0, 0
FROM Bookings b JOIN Services s ON s.name = 'Морська прогулянка'
WHERE b.comment = 'SEED_DEMO_PARTIAL'
  AND NOT EXISTS (SELECT 1 FROM BookingItems bi WHERE bi.booking_id = b.id AND bi.service_id = s.id);

INSERT INTO Payments (booking_id, amount, payment_method)
SELECT b.id, ROUND(b.total_price / 2, 2), 'card'
FROM Bookings b
WHERE b.comment = 'SEED_DEMO_PARTIAL' AND b.total_price > 0
  AND NOT EXISTS (SELECT 1 FROM Payments p WHERE p.booking_id = b.id);

WITH cust AS (SELECT id FROM Customers WHERE email = 'mariia@example.com'),
     mgr AS (SELECT id FROM Users WHERE username = 'manager')
INSERT INTO Bookings (customer_id, manager_id, status, comment)
SELECT cust.id, mgr.id, 'new', 'SEED_DEMO_PAID'
FROM cust, mgr
WHERE NOT EXISTS (SELECT 1 FROM Bookings WHERE comment = 'SEED_DEMO_PAID');

INSERT INTO BookingItems (booking_id, service_id, persons_count, unit_price, item_price)
SELECT b.id, s.id, 1, 0, 0
FROM Bookings b JOIN Services s ON s.name = 'Гірський похід'
WHERE b.comment = 'SEED_DEMO_PAID'
  AND NOT EXISTS (SELECT 1 FROM BookingItems bi WHERE bi.booking_id = b.id AND bi.service_id = s.id);

INSERT INTO Payments (booking_id, amount, payment_method)
SELECT b.id, b.total_price, 'card'
FROM Bookings b
WHERE b.comment = 'SEED_DEMO_PAID' AND b.total_price > 0
  AND NOT EXISTS (SELECT 1 FROM Payments p WHERE p.booking_id = b.id);

WITH cust AS (SELECT id FROM Customers WHERE email = 'oleksandr@example.com'),
     mgr AS (SELECT id FROM Users WHERE username = 'manager')
INSERT INTO Bookings (customer_id, manager_id, status, comment)
SELECT cust.id, mgr.id, 'new', 'SEED_DEMO_COMPLETED'
FROM cust, mgr
WHERE NOT EXISTS (SELECT 1 FROM Bookings WHERE comment = 'SEED_DEMO_COMPLETED');

INSERT INTO BookingItems (booking_id, service_id, persons_count, unit_price, item_price)
SELECT b.id, s.id, 1, 0, 0
FROM Bookings b JOIN Services s ON s.name = 'Трансфер Львів аеропорт'
WHERE b.comment = 'SEED_DEMO_COMPLETED'
  AND NOT EXISTS (SELECT 1 FROM BookingItems bi WHERE bi.booking_id = b.id AND bi.service_id = s.id);

INSERT INTO Payments (booking_id, amount, payment_method)
SELECT b.id, b.total_price, 'bank_transfer'
FROM Bookings b
WHERE b.comment = 'SEED_DEMO_COMPLETED' AND b.total_price > 0
  AND NOT EXISTS (SELECT 1 FROM Payments p WHERE p.booking_id = b.id);

UPDATE Bookings SET status = 'completed'
WHERE comment = 'SEED_DEMO_COMPLETED' AND status = 'paid';

WITH cust AS (SELECT id FROM Customers WHERE email = 'mariia@example.com'),
     mgr AS (SELECT id FROM Users WHERE username = 'manager')
INSERT INTO Bookings (customer_id, manager_id, status, comment)
SELECT cust.id, mgr.id, 'new', 'SEED_DEMO_CANCELLED'
FROM cust, mgr
WHERE NOT EXISTS (SELECT 1 FROM Bookings WHERE comment = 'SEED_DEMO_CANCELLED');

INSERT INTO BookingItems (booking_id, service_id, persons_count, unit_price, item_price)
SELECT b.id, s.id, 1, 0, 0
FROM Bookings b JOIN Services s ON s.name = 'Тур Стамбул на 5 днів'
WHERE b.comment = 'SEED_DEMO_CANCELLED'
  AND NOT EXISTS (SELECT 1 FROM BookingItems bi WHERE bi.booking_id = b.id AND bi.service_id = s.id);

UPDATE Bookings SET status = 'cancelled'
WHERE comment = 'SEED_DEMO_CANCELLED' AND status <> 'cancelled';
