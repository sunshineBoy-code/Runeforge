SET NAMES utf8mb4;
CREATE TABLE IF NOT EXISTS `spell_users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `login` varchar(32) DEFAULT NULL,
  `nick` varchar(24) DEFAULT NULL,
  `salt` char(32) DEFAULT NULL,
  `digest` binary(64) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `login` (`login`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_sessions` (
  `token` char(64) NOT NULL,
  `uid` int(11) DEFAULT NULL,
  `expires` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_characters` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `uid` int(11) DEFAULT NULL,
  `name` varchar(24) DEFAULT NULL,
  `job` varchar(16) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uid` (`uid`,`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_rooms` (
  `code` char(32) NOT NULL,
  `port` int(11) DEFAULT NULL,
  `host` int(11) DEFAULT NULL,
  `started` int(11) DEFAULT '0',
  `created` bigint(20) DEFAULT NULL,
  `seed` varchar(32) DEFAULT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_members` (
  `uid` int(11) NOT NULL,
  `cid` int(11) DEFAULT NULL,
  `code` char(32) DEFAULT NULL,
  `ready` int(11) DEFAULT '0',
  `ticket` char(36) DEFAULT NULL,
  `entered` int(11) DEFAULT '0',
  PRIMARY KEY (`uid`),
  UNIQUE KEY `cid` (`cid`),
  KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_friends` (
  `sender` int(11) NOT NULL,
  `recipient` int(11) NOT NULL,
  `accepted` int(11) DEFAULT '0',
  PRIMARY KEY (`sender`,`recipient`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_history` (
  `uid` int(11) NOT NULL,
  `code` char(32) NOT NULL,
  `hero` varchar(24) DEFAULT NULL,
  `result` varchar(12) DEFAULT NULL,
  `kills` int(11) DEFAULT NULL,
  `seconds` int(11) DEFAULT NULL,
  `ended` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`uid`,`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_runs` (
  `server_port` smallint(5) unsigned NOT NULL,
  `room` varbinary(128) NOT NULL,
  `version` int(10) unsigned NOT NULL,
  `saved` bigint(20) unsigned NOT NULL,
  `digest` char(64) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
  `body` longblob NOT NULL,
  `mirror` longblob NOT NULL,
  PRIMARY KEY (`server_port`,`room`),
  KEY `expire_index` (`server_port`,`version`,`saved`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8;
CREATE TABLE IF NOT EXISTS `spell_locks` (
  `code` char(32) NOT NULL,
  `title` varchar(24) DEFAULT NULL,
  `salt` char(32) DEFAULT NULL,
  `digest` binary(64) DEFAULT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_modes` (
  `code` char(32) NOT NULL,
  `mode` varchar(12) NOT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS `spell_records` (
  `uid` int(11) NOT NULL,
  `code` char(32) NOT NULL,
  `mode` varchar(12) DEFAULT NULL,
  `ticks` bigint(20) DEFAULT NULL,
  `valid` tinyint(4) DEFAULT NULL,
  `detail` json DEFAULT NULL,
  PRIMARY KEY (`uid`,`code`),
  KEY `ranking` (`mode`,`valid`,`ticks`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
