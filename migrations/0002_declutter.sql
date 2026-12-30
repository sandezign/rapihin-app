CREATE TABLE `approval_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`item_id` text NOT NULL,
	`decision` text NOT NULL,
	`requester_member_id` text NOT NULL,
	`status` text NOT NULL,
	`resolved_by_member_id` text,
	`requested_at` integer NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`household_id`,`item_id`) REFERENCES `items`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`requester_member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`resolved_by_member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "approval_requests_resolved_check" CHECK(("approval_requests"."status" = 'pending') = ("approval_requests"."resolved_at" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `approval_requests_pending_idx` ON `approval_requests` (`item_id`) WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX `approval_requests_household_idx` ON `approval_requests` (`household_id`,`status`);--> statement-breakpoint
CREATE TABLE `declutter_session_items` (
	`session_id` text NOT NULL,
	`item_id` text NOT NULL,
	`household_id` text NOT NULL,
	`position` integer NOT NULL,
	`decision` text,
	`decided_at` integer,
	PRIMARY KEY(`session_id`, `item_id`),
	FOREIGN KEY (`household_id`,`session_id`) REFERENCES `declutter_sessions`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`household_id`,`item_id`) REFERENCES `items`(`household_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `declutter_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`member_id` text NOT NULL,
	`category` text,
	`status` text NOT NULL,
	`creation_request_id` text NOT NULL,
	`started_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`household_id`,`member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "declutter_sessions_completed_check" CHECK(("declutter_sessions"."status" = 'completed') = ("declutter_sessions"."completed_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `declutter_sessions_scope_idx` ON `declutter_sessions` (`household_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `declutter_sessions_open_idx` ON `declutter_sessions` (`member_id`) WHERE status <> 'completed';--> statement-breakpoint
CREATE UNIQUE INDEX `declutter_sessions_creation_request_idx` ON `declutter_sessions` (`member_id`,`creation_request_id`);--> statement-breakpoint
ALTER TABLE `items` ADD `review_on` text;