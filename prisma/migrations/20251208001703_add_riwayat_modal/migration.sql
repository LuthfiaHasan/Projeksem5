/*
  Warnings:

  - You are about to drop the column `jumlah` on the `modaltoko` table. All the data in the column will be lost.
  - You are about to drop the column `keterangan` on the `modaltoko` table. All the data in the column will be lost.
  - You are about to drop the column `tanggal` on the `modaltoko` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `modaltoko` DROP COLUMN `jumlah`,
    DROP COLUMN `keterangan`,
    DROP COLUMN `tanggal`,
    ADD COLUMN `saldo` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    MODIFY `id` INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE `Pembelian` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tanggal` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `vendorId` INTEGER NULL,
    `total` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PembelianItem` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pembelianId` INTEGER NOT NULL,
    `produkId` INTEGER NOT NULL,
    `qty` INTEGER NOT NULL,
    `hargaBeli` INTEGER NOT NULL,
    `subtotal` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RiwayatModal` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tanggal` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `jumlah` INTEGER NOT NULL,
    `keterangan` VARCHAR(191) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Pembelian` ADD CONSTRAINT `Pembelian_vendorId_fkey` FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PembelianItem` ADD CONSTRAINT `PembelianItem_pembelianId_fkey` FOREIGN KEY (`pembelianId`) REFERENCES `Pembelian`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PembelianItem` ADD CONSTRAINT `PembelianItem_produkId_fkey` FOREIGN KEY (`produkId`) REFERENCES `Produk`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
