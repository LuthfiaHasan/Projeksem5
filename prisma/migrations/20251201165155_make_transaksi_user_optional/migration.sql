-- DropForeignKey
ALTER TABLE `transaksi` DROP FOREIGN KEY `Transaksi_userId_fkey`;

-- DropIndex
DROP INDEX `Transaksi_userId_fkey` ON `transaksi`;

-- AlterTable
ALTER TABLE `transaksi` MODIFY `userId` INTEGER NULL;

-- AddForeignKey
ALTER TABLE `Transaksi` ADD CONSTRAINT `Transaksi_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
