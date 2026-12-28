-- Extra database for the theme's PHP feature tests (tests/php/phpunit.xml forces DB_DATABASE=testing).
-- The MariaDB image creates the `panel` database and the `panel` user from MARIADB_* env before
-- running this script; grant that user access to `testing` too.
CREATE DATABASE IF NOT EXISTS testing CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON testing.* TO 'panel'@'%';
FLUSH PRIVILEGES;
