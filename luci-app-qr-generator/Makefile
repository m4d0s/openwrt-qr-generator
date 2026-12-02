# SPDX-License-Identifier: MIT
#
# LuCI QR Code Generator

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-qr-generator
PKG_VERSION:=1.3
PKG_RELEASE:=1

PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE

LUCI_TITLE:=LuCI QR Code Generator (Wi-Fi, text, URL, e-mail, vCard)
LUCI_DEPENDS:=+luci-base +qrencode +rpcd-mod-ucode +ucode-mod-fs +ucode-mod-uci
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
