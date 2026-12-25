// SVGs de payment-icons 1.2.1 (MPL-2.0), exceto Pix e Mastercard.
const methods = [
  ["pix", "Pix"], ["visa", "Visa"], ["mastercard", "Mastercard"], ["elo", "Elo"],
  ["amex", "American Express"], ["hipercard", "Hipercard"], ["discover", "Discover"], ["diners", "Diners Club"],
];

export default function PaymentStrip() {
  return (
    <div className="payment-strip" role="group" aria-label="Meios de pagamento">
      {methods.map(([file, label]) => (
        <img key={file} src={`/assets/payments/${file}.svg`} alt={label} width={34} height={22} />
      ))}
    </div>
  );
}
