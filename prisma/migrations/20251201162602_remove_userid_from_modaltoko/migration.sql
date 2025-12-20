/*
  Warnings:

  - You are about to drop the column `userId` on the `modaltoko` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE `modaltoko` DROP FOREIGN KEY `ModalToko_userId_fkey`;

-- DropIndex
DROP INDEX `ModalToko_userId_fkey` ON `modaltoko`;

-- AlterTable
ALTER TABLE `modaltoko` DROP COLUMN `userId`;
