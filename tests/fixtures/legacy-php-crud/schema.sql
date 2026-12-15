-- Legacy PHP CRUD Fixture Schema & Seed Data
CREATE DATABASE IF NOT EXISTS legacy_crud;
USE legacy_crud;

DROP TABLE IF EXISTS items;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_md5 VARCHAR(32) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_items_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Demo user: demo@example.com / password123 (MD5: 482c811da5d5b4bc6d497ffa98491e38)
INSERT INTO users (id, name, email, password_md5) VALUES
(1, 'Demo User', 'demo@example.com', '482c811da5d5b4bc6d497ffa98491e38');

INSERT INTO items (user_id, title, description) VALUES
(1, 'Legacy Server Audit', 'Review PHP 7.4 endpoints and mysqli queries'),
(1, 'Database Backup', 'Export MySQL dump before migration');
