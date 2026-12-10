/*
 * CONFIGURAÇÃO DO APP — edite só este arquivo.
 *
 * APP_NAME .......... nome mostrado no app (troque quando decidirem o nome).
 * APPS_SCRIPT_URL ... URL do App da Web do Apps Script instalado na planilha de assinantes
 *                     (veja LEIA-ME.md). Com ela, contas, senhas, plano, contagem diária,
 *                     comentários e questões vêm da planilha Google. O navegador guarda só
 *                     um código de sessão. Vazio = modo demonstração (tudo no navegador).
 * SHEET_CSV_URL ..... só para o modo demonstração: link CSV da aba "Questoes" publicada na web.
 *                     Com APPS_SCRIPT_URL, as questões vêm pelo Apps Script e a planilha
 *                     de questões não precisa ser publicada.
 *                     Google Planilhas: Arquivo > Compartilhar > Publicar na web >
 *                     escolha a aba Questoes > formato CSV > Publicar > copie o link.
 *                     Vazio = usa as questões de demonstração (questoes.js).
 *                     Só entram no app as linhas com status "Publicada".
 * PIX_QR_IMAGE ...... caminho da imagem do QR Code fixo (ex.: "pix-qrcode.png").
 * PIX_COPIA_E_COLA .. código "copia e cola" do mesmo PIX.
 * PRECO_MENSAL ...... valor da assinatura.
 * LIMITE_GRATIS ..... questões por dia no plano gratuito.
 * DEMO .............. true mostra o botão "simular PIX conferido" (só no modo demonstração).
 */
window.APP_CONFIG = {
  APP_NAME: "Simulados",
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbx7Vgp1hG7yKHcwxYOYedWXaK9Xu-d3hUu4zPrDlLuM9Vu60nY9QlI8SeU3j08z7NXmXw/exec",
  SHEET_CSV_URL: "",
  PIX_QR_IMAGE: "pix-qrcode.png",
  PIX_COPIA_E_COLA: "00020126580014br.gov.bcb.pix0136be175f22-5e70-4903-b424-fe10ec7479aa520400005303986540515.005802BR5911JAMIL FILHO6006CUIABA62070503***6304B016",
  PRECO_MENSAL: 15,
  LIMITE_GRATIS: 2,
  DIAS_ACESSO: 30,
  FUSO: "America/Sao_Paulo",
  DEMO: false
};
