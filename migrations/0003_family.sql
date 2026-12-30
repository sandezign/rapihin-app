CREATE TABLE `invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`role` text NOT NULL,
	`invited_by_member_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`accepted_at` integer,
	`accepted_by_user_id` text,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`accepted_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`invited_by_member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "invitations_role_check" CHECK("invitations"."role" in ('co_admin', 'member', 'limited')),
	CONSTRAINT "invitations_used_once_check" CHECK(not ("invitations"."accepted_at" is not null and "invitations"."revoked_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_token_idx` ON `invitations` (`token_hash`);--> statement-breakpoint
CREATE INDEX `invitations_household_idx` ON `invitations` (`household_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `member_preferences` (
	`member_id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`remind_due` integer NOT NULL,
	`remind_approvals` integer NOT NULL,
	`suggestions` integer NOT NULL,
	`review_every_days` integer,
	`last_review_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`household_id`,`member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "member_preferences_interval_check" CHECK("member_preferences"."review_every_days" is null or "member_preferences"."review_every_days" in (7, 30, 90))
);
