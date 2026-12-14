const contour = document.querySelector('.contour');
for (let i = 0; i < 44; i++) {
  const line = document.createElement('i');
  line.style.transform = `translate(-50%, -50%) rotate(${i * 2.6}deg) scale(${1 - i * 0.014})`;
  contour.append(line);
}
