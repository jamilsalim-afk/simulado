/*
 * CONFIGURAÇÃO DO APP — edite só este arquivo.
 *
 * APP_NAME .......... nome mostrado no app (troque quando decidirem o nome).
 * SHEET_CSV_URL ..... link CSV da aba "Questoes" publicada na web.
 *                     Google Planilhas: Arquivo > Compartilhar > Publicar na web >
 *                     escolha a aba Questoes > formato CSV > Publicar > copie o link.
 *                     Vazio = usa as questões de demonstração (questoes.js).
 *                     Só entram no app as linhas com status "Publicada".
 * PIX_QR_IMAGE ...... caminho da imagem do QR Code fixo (ex.: "pix-qrcode.png").
 * PIX_COPIA_E_COLA .. código "copia e cola" do mesmo PIX.
 * PRECO_MENSAL ...... valor da assinatura.
 * LIMITE_GRATIS ..... questões por dia no plano gratuito.
 * DEMO .............. true mostra botões de demonstração (ex.: simular PIX confirmado).
 *                     Em produção, deixe false e ligue o login ao Supabase.
 */
window.APP_CONFIG = {
  APP_NAME: "Simulados",
  SHEET_CSV_URL: "",
  PIX_QR_IMAGE: "",
  PIX_COPIA_E_COLA: "",
  PRECO_MENSAL: 15,
  LIMITE_GRATIS: 2,
  DIAS_ACESSO: 30,
  FUSO: "America/Sao_Paulo",
  DEMO: true
};
