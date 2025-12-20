/*
  Warnings:

  - Added the required column `namaSnapshot` to the `TransaksiItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `produkType` to the `TransaksiItem` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE `transaksiitem` DROP FOREIGN KEY `TransaksiItem_produkId_fkey`;

-- DropIndex
DROP INDEX `TransaksiItem_produkId_fkey` ON `transaksiitem`;

-- AlterTable
ALTER TABLE `transaksiitem` ADD COLUMN `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `namaSnapshot` VARCHAR(191) NOT NULL,
    ADD COLUMN `produkDigitalId` INTEGER NULL,
    ADD COLUMN `produkType` ENUM('FISIK', 'DIGITAL') NOT NULL,
    MODIFY `produkId` INTEGER NULL;

-- CreateTable
CREATE TABLE `ProdukDigital` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nama` VARCHAR(191) NOT NULL,
    `image` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `hargaBeli` INTEGER NOT NULL,
    `hargaJual` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TransaksiItem` ADD CONSTRAINT `TransaksiItem_produkId_fkey` FOREIGN KEY (`produkId`) REFERENCES `Produk`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TransaksiItem` ADD CONSTRAINT `TransaksiItem_produkDigitalId_fkey` FOREIGN KEY (`produkDigitalId`) REFERENCES `ProdukDigital`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- RedefineIndex
CREATE INDEX `TransaksiItem_transaksiId_idx` ON `TransaksiItem`(`transaksiId`);
DROP INDEX `TransaksiItem_transaksiId_fkey` ON `transaksiitem`;
