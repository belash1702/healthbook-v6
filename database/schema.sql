-- ============================================================================
-- Personalized Health Monitoring and Wellness Recommendation System (v2)
-- MySQL Database Schema & Verified Seed Data
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `health_wellness_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `health_wellness_db`;

DROP TABLE IF EXISTS `chat_messages`;
DROP TABLE IF EXISTS `chat_conversations`;
DROP TABLE IF EXISTS `consultations`;
DROP TABLE IF EXISTS `consent_settings`;
DROP TABLE IF EXISTS `health_logs`;
DROP TABLE IF EXISTS `doctor_profiles`;
DROP TABLE IF EXISTS `users`;

-- 1. Users Table
CREATE TABLE `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('user', 'doctor', 'admin') NOT NULL DEFAULT 'user',
  `age` INT NULL,
  `sex` ENUM('Male', 'Female', 'Other') NULL,
  `height_cm` DECIMAL(5,2) NULL,
  `wellness_goal` VARCHAR(255) DEFAULT 'Maintain balanced daily wellness',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Doctor Profiles
CREATE TABLE `doctor_profiles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL UNIQUE,
  `specialty` VARCHAR(120) NOT NULL,
  `license_number` VARCHAR(80) NOT NULL,
  `bio` TEXT,
  `billing_model` ENUM('hourly', 'monthly', 'both') NOT NULL DEFAULT 'both',
  `hourly_rate_bdt` DECIMAL(10,2) DEFAULT 800.00,
  `monthly_rate_bdt` DECIMAL(10,2) DEFAULT 3000.00,
  `bkash_number` VARCHAR(30) NULL,
  `nagad_number` VARCHAR(30) NULL,
  `is_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `verified_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_doctor_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Daily Health Logs
CREATE TABLE `health_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `log_date` DATE NOT NULL,
  `weight_kg` DECIMAL(5,2) NOT NULL,
  `bmi` DECIMAL(4,1) NOT NULL,
  `steps` INT NOT NULL,
  `sleep_hours` DECIMAL(4,2) NOT NULL,
  `water_liters` DECIMAL(4,2) NOT NULL,
  `notes` VARCHAR(500) NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `unique_user_date` (`user_id`, `log_date`),
  CONSTRAINT `fk_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Explicit Consent Controls
CREATE TABLE `consent_settings` (
  `user_id` INT PRIMARY KEY,
  `allow_ai_data` TINYINT(1) NOT NULL DEFAULT 1,
  `allow_doctor_data` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_consent_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Doctor Consultations & bKash/Nagad Payment Records
CREATE TABLE `consultations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `patient_id` INT NOT NULL,
  `doctor_id` INT NOT NULL,
  `plan_type` ENUM('hourly', 'monthly') NOT NULL,
  `payment_method` ENUM('bkash', 'nagad') NOT NULL DEFAULT 'bkash',
  `sender_number` VARCHAR(30) NULL,
  `amount_paid_bdt` DECIMAL(10,2) NOT NULL,
  `payment_status` ENUM('pending_verification', 'paid', 'rejected', 'refunded') NOT NULL DEFAULT 'pending_verification',
  `transaction_ref` VARCHAR(80) NOT NULL,
  `patient_question` TEXT NOT NULL,
  `shared_logs_snapshot` JSON NULL,
  `doctor_advice` TEXT NULL,
  `followup_notes` TEXT NULL,
  `status` ENUM('pending', 'answered') NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `answered_at` TIMESTAMP NULL,
  CONSTRAINT `fk_consult_patient` FOREIGN KEY (`patient_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_consult_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. AI Chatbot Conversations & History
CREATE TABLE `chat_conversations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `title` VARCHAR(255) NOT NULL DEFAULT 'New Conversation',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_chat_conv_user` (`user_id`),
  CONSTRAINT `fk_chat_conv_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `chat_messages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `conversation_id` INT NULL,
  `sender` ENUM('user', 'ai') NOT NULL,
  `message` TEXT NOT NULL,
  `used_personal_context` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_chat_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_chat_conv` FOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================================
-- VERIFIED SEED DATA (Password for ALL accounts below is: password123)
-- ============================================================================

INSERT INTO `users` (`id`, `full_name`, `email`, `password_hash`, `role`, `age`, `sex`, `height_cm`, `wellness_goal`) VALUES
(1, 'System Admin', 'admin@wellness.com', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'admin', 32, 'Male', 175.0, 'Platform Governance'),
(2, 'Dr. Mahmudur Rahman', 'dr.rahman@wellness.com', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'doctor', 38, 'Male', 174.0, 'Preventive Medicine & Lifestyle'),
(3, 'Dr. Nadia Sultana', 'dr.sultana@wellness.com', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'doctor', 34, 'Female', 162.0, 'Clinical Nutrition & Sleep Health'),
(4, 'Md. Al Fahim Belash', 'fahim@wellness.com', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'user', 25, 'Male', 165.0, 'Gradual weight loss and better sleep');

INSERT INTO `doctor_profiles` (`user_id`, `specialty`, `license_number`, `bio`, `billing_model`, `hourly_rate_bdt`, `monthly_rate_bdt`, `bkash_number`, `nagad_number`, `is_verified`, `verified_at`) VALUES
(2, 'Internal Medicine & Lifestyle Specialist', 'BMDC-A-45892', '8+ years helping patients improve weight, sleep routines, and sustainable physical activity.', 'both', 800.00, 3000.00, '01711223344', '01811223344', 1, NOW()),
(3, 'Nutrition & Metabolic Wellness', 'BMDC-A-51209', 'Focuses on evidence-based nutrition, hydration habits, and gradual weight management.', 'both', 700.00, 2500.00, '01911223344', NULL, 0, NULL);

INSERT INTO `consent_settings` (`user_id`, `allow_ai_data`, `allow_doctor_data`) VALUES
(4, 1, 1);

INSERT INTO `health_logs` (`user_id`, `log_date`, `weight_kg`, `bmi`, `steps`, `sleep_hours`, `water_liters`, `notes`) VALUES
(4, DATE_SUB(CURDATE(), INTERVAL 6 DAY), 90.0, 33.0, 4200, 6.0, 1.8, 'Started tracking daily habits'),
(4, DATE_SUB(CURDATE(), INTERVAL 5 DAY), 89.8, 32.9, 5600, 6.5, 2.1, 'Evening walk around campus'),
(4, DATE_SUB(CURDATE(), INTERVAL 4 DAY), 89.7, 32.9, 6100, 7.0, 2.3, 'Felt more energetic'),
(4, DATE_SUB(CURDATE(), INTERVAL 3 DAY), 89.5, 32.8, 7400, 7.2, 2.5, 'Hit hydration target'),
(4, DATE_SUB(CURDATE(), INTERVAL 2 DAY), 89.3, 32.8, 8100, 7.5, 2.4, 'Reached 8k steps milestone'),
(4, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 89.1, 32.7, 7800, 7.0, 2.6, 'Consistent sleep schedule'),
(4, CURDATE(), 88.9, 32.6, 8500, 7.5, 2.7, 'Feeling great today');

INSERT INTO `consultations` (`patient_id`, `doctor_id`, `plan_type`, `payment_method`, `sender_number`, `amount_paid_bdt`, `payment_status`, `transaction_ref`, `patient_question`, `shared_logs_snapshot`, `doctor_advice`, `followup_notes`, `status`, `answered_at`) VALUES
(4, 2, 'hourly', 'bkash', '01700112233', 800.00, 'paid', 'BKH9A2X7P1', 'My BMI is around 32.6 and I recently increased my steps to 8,000/day. What safe weekly weight loss pace should I aim for?', '[{"log_date":"2026-11-14","weight_kg":89.1,"bmi":32.7,"steps":7800,"sleep_hours":7.0,"water_liters":2.6}]', 'Great consistency over the past week! Aim for a gradual loss of 0.5 kg per week. Keep walking 8,000+ steps daily, prioritize 7–8 hours of sleep, and avoid sugary drinks.', 'Share your next 14 days of weight and sleep logs in 2 weeks for a follow-up check.', 'answered', NOW());

SET FOREIGN_KEY_CHECKS = 1;

-- 7. Personal Daily Wellness Targets
CREATE TABLE IF NOT EXISTS `user_health_targets` (
  `user_id` INT PRIMARY KEY,
  `target_steps` INT NOT NULL DEFAULT 8000,
  `target_sleep_hours` DECIMAL(4,2) NOT NULL DEFAULT 7.00,
  `target_water_liters` DECIMAL(4,2) NOT NULL DEFAULT 2.50,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_target_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. 1-to-1 Paid Consultation Chat Messages
CREATE TABLE IF NOT EXISTS `consultation_messages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `consultation_id` INT NOT NULL,
  `sender_id` INT NOT NULL,
  `sender_role` ENUM('user', 'doctor') NOT NULL,
  `message_text` TEXT NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_cmsg_consult` FOREIGN KEY (`consultation_id`) REFERENCES `consultations`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cmsg_sender` FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `user_health_targets` (`user_id`, `target_steps`, `target_sleep_hours`, `target_water_liters`) VALUES
(4, 8000, 7.00, 2.50)
ON DUPLICATE KEY UPDATE `target_steps` = VALUES(`target_steps`);

INSERT INTO `consultation_messages` (`consultation_id`, `sender_id`, `sender_role`, `message_text`) VALUES
(1, 4, 'user', 'Thank you Doctor! Should I measure my weight first thing in the morning before breakfast?'),
(1, 2, 'doctor', 'Yes, weigh yourself once a week in the morning after using the restroom and before eating for the most consistent tracking.');
