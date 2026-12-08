-- Esquema de AnimeStack (aprobado en la Fase 0).
-- Idempotente: se puede correr varias veces con `npm run db:migrate`.

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(30)  NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  -- Sube al cambiar el nombre: los tokens anteriores dejan de valer. Cerrar sesión no la sube.
  token_version INT UNSIGNED NOT NULL DEFAULT 0,
  -- Avatar ya recortado y comprimido en el navegador (máx. 300 KB: jpeg, png o webp).
  avatar            MEDIUMBLOB  NULL,
  avatar_type       VARCHAR(20) NULL,
  avatar_updated_at TIMESTAMP   NULL,
  -- Idioma de los correos ('es' | 'en'): se guarda al registrarse, al entrar y desde el selector.
  lang                CHAR(2)    NOT NULL DEFAULT 'es',
  -- Avisos de amistad por correo (1 = encendidos).
  email_notifications TINYINT(1) NOT NULL DEFAULT 1,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS user_anime (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          INT UNSIGNED NOT NULL,
  mal_id           INT UNSIGNED NOT NULL,
  title            VARCHAR(255) NOT NULL,
  -- NULL = sin consultar al catálogo; '' = no tiene título en inglés.
  title_english    VARCHAR(255) NULL,
  image_url        VARCHAR(512),
  genres           JSON,
  episodes_total   SMALLINT UNSIGNED NULL,
  status           ENUM('watched','watching','plan_to_watch','dropped') NOT NULL,
  episodes_watched SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  score            TINYINT UNSIGNED NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_anime (user_id, mal_id),
  KEY ix_user_status (user_id, status),
  KEY ix_user_updated (user_id, updated_at),
  CONSTRAINT chk_user_anime_score CHECK (score BETWEEN 1 AND 10),
  CONSTRAINT fk_user_anime_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS friendships (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  requester_id INT UNSIGNED NOT NULL,
  addressee_id INT UNSIGNED NOT NULL,
  status       ENUM('pending','accepted') NOT NULL DEFAULT 'pending',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  accepted_at  TIMESTAMP NULL,
  -- VIRTUAL (no STORED): MySQL no permite STORED sobre columnas con FK en CASCADE.
  user_low     INT UNSIGNED AS (LEAST(requester_id, addressee_id)) VIRTUAL,
  user_high    INT UNSIGNED AS (GREATEST(requester_id, addressee_id)) VIRTUAL,
  UNIQUE KEY uq_pair (user_low, user_high),
  KEY ix_addressee_status (addressee_id, status),
  KEY ix_requester_status (requester_id, status),
  CONSTRAINT chk_not_self CHECK (requester_id <> addressee_id),
  CONSTRAINT fk_friend_requester FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_friend_addressee FOREIGN KEY (addressee_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS share_links (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  -- base64url distingue mayúsculas, así que la comparación es binaria.
  token         CHAR(43) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status_filter ENUM('watched','watching','plan_to_watch','dropped') NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  revoked_at    TIMESTAMP NULL,
  UNIQUE KEY uq_token (token),
  KEY ix_share_user (user_id),
  CONSTRAINT fk_share_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Recuperar la contraseña (C-9). El token viaja por correo y nunca se guarda: solo su SHA-256
-- en hexadecimal. Las fechas van en UTC y las escribe la app.
CREATE TABLE IF NOT EXISTS password_resets (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at    DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_password_resets_token (token_hash),
  KEY ix_password_resets_user (user_id, created_at),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
