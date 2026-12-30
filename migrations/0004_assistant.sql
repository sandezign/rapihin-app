CREATE TABLE `assistant_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`member_id` text NOT NULL,
	`kind` text NOT NULL,
	`requested_at` integer NOT NULL,
	FOREIGN KEY (`household_id`,`member_id`) REFERENCES `household_members`(`household_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `assistant_requests_member_idx` ON `assistant_requests` (`member_id`,`requested_at`);