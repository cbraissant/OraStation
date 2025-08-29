document.querySelector('#start').addEventListener('click', onStartButtonClick)
document.querySelector('#stop').addEventListener('click', onStopButtonClick)


/* Telemetry */
let SERVICE_UUID = '4bc17c30-8818-473f-8155-7fd09e41b355'
let CHARACTERISTIC_UUID = '4bc17c31-8818-473f-8155-7fd09e41b355'

/* System Info */
let SYSTEM_INFO_UUID = '1c296c70-7d1b-4c92-a572-9fb9eafcc93c'
let FW_VERSION_UUID = '1c296c71-7d1b-4c92-a572-9fb9eafcc93c'
let BUILD_TIME_UUID = '1c296c72-7d1b-4c92-a572-9fb9eafcc93c'
let BOARD_NAME_UUID = '1c296c73-7d1b-4c92-a572-9fb9eafcc93c'
let BLE_MAC_UUID = '1c296c74-7d1b-4c92-a572-9fb9eafcc93c'
let DEVICE_ID_UUID = '1c296c75-7d1b-4c92-a572-9fb9eafcc93c'


let device
let telemetryCharacteristic;
let datapoints = [];
let labelIndex = 0;
let datasets;
const DATA_LENGTH = 1000;
const NUM_SENSORS = 3;
const TIMESTAMP = 1;

let chartInterval;
let ble = document.getElementById('ble');
let fps = document.getElementById('fps');

const elements = {
    timestamp: document.getElementById('timestamp'),
    humidity: document.getElementById('humidity'),
    temperature: document.getElementById('temperature'),
    pressure: document.getElementById('pressure'),
    co2: document.getElementById('co2'),
    accelX: document.getElementById('accelX'),
    accelY: document.getElementById('accelY'),
    accelZ: document.getElementById('accelZ'),
    gyroX: document.getElementById('gyroX'),
    gyroY: document.getElementById('gyroY'),
    gyroZ: document.getElementById('gyroZ'),
    ppgRed: document.getElementById('ppgRed'),
    ppgIR: document.getElementById('ppgIR'),
    ppgGreen: document.getElementById('ppgGreen'),
    magnX: document.getElementById('magnX'),
    magnY: document.getElementById('magnY'),
    magnZ: document.getElementById('magnZ'),
}

// ************************************************************


async function readString(characteristic) {
    const value = await characteristic.readValue();
    return new TextDecoder("utf-8").decode(value.buffer); 
}


async function onStartButtonClick() {
  
    try {
        if(!device){
            console.log('Requesting Bluetooth Device...');
            console.log('Service UUID:' + SERVICE_UUID);
            
            device = await navigator.bluetooth.requestDevice({
                // acceptAllDevices : true
                filters: [{ name: ["OraOne_v01"] }],
                optionalServices: [SERVICE_UUID, SYSTEM_INFO_UUID]
            });
            
            console.log('• Name:             ' + device.name);
            console.log('• Id:               ' + device.id);
            console.log('• Connected:        ' + device.gatt.connected)
        }
        
        
        console.log('Connecting to GATT Server...');
        const server = await device.gatt.connect();
        console.log(server)

        await readTelemetryData(server)
        await readSystemInfo(server)

    } catch (error) {
        console.error('Argh! ' + error);
    }
}

async function readTelemetryData(server) {
        /* Telemetry */
        console.log('Getting Telemetry service...');
        const telemetryService = await server.getPrimaryService(SERVICE_UUID);
        console.log(telemetryService)
        
        console.log('Getting Telemetry characteristic...');
        telemetryCharacteristic = await telemetryService.getCharacteristic(CHARACTERISTIC_UUID);
        console.log(telemetryCharacteristic)
        
        await telemetryCharacteristic.startNotifications();
        
        console.log('Notifications started');
        telemetryCharacteristic.addEventListener('characteristicvaluechanged',
            handleTelemetryNotifications);
}


async function readSystemInfo(server) {
    try {
        console.log('Connecting to System Info service...');
        const systemInfoService = await server.getPrimaryService(SYSTEM_INFO_UUID);

        firmwareCharacteristic = await systemInfoService.getCharacteristic(FW_VERSION_UUID);
        let firmwareValue = await readString(firmwareCharacteristic)
        console.log(firmwareValue);

        buildTimeCharacteristic = await systemInfoService.getCharacteristic(BUILD_TIME_UUID);
        let buildTimeValue = await readString(buildTimeCharacteristic);
        console.log(buildTimeValue);

        boardNameCharacteristic = await systemInfoService.getCharacteristic(BOARD_NAME_UUID);
        let boardNameValue = await readString(boardNameCharacteristic);
        console.log(boardNameValue);

        bleMacCharacteristic = await systemInfoService.getCharacteristic(BLE_MAC_UUID);
        let bleMacValue = await readString(bleMacCharacteristic);
        console.log(bleMacValue);

        deviceCharacteristic = await systemInfoService.getCharacteristic(DEVICE_ID_UUID);
        let deviceValue = await readString(deviceCharacteristic);
        console.log(deviceValue);

    } catch (error) {
        console.error('Argh! ' + error);
    }
} 

// ************************************************************


async function onStopButtonClick() {
    console.log("Interval stopped");
    
    if (telemetryCharacteristic) {
        try {
            await telemetryCharacteristic.stopNotifications();
            telemetryCharacteristic.removeEventListener('characteristicvaluechanged',
                handleTelemetryNotifications);
            device.gatt.disconnect();
            console.log('• Notifications stopped');
            clearInterval(chartInterval);
        } catch (error) {
            console.log('Argh! ' + error);
        }
    }
}


// ************************************************************
const colors = [
    'rgba(255, 99, 132, 0.6)',
    'rgba(54, 162, 235, 0.6)',
    'rgba(255, 206, 86, 0.6)',
    'rgba(75, 192, 192, 0.6)',
    'rgba(153, 102, 255, 0.6)',
    'rgba(255, 159, 64, 0.6)',
    'rgba(199, 199, 199, 0.6)',
    'rgba(83, 102, 255, 0.6)',
    'rgba(150, 150, 50, 0.6)',
    'rgba(123, 22, 255, 0.6)',
    'rgba(66, 159, 200, 0.6)'
];


let labels = Array(DATA_LENGTH).fill(0);

// Initialize an array of empty arrays
let sensorsData = Array.from({ length: NUM_SENSORS }, () => Array(DATA_LENGTH).fill(0));
console.log(sensorsData)



function handleTelemetryNotifications(event) {

    let rawDataReceived = event.target.value;
    let dataView = new DataView(rawDataReceived.buffer);
  
    let numByteReceived = rawDataReceived.byteLength;
    // console.log("Number of byte received: " + numByteReceived)
    // console.log(rawDataReceived)

    let timestamp = dataView.getInt32(0, true);  // true for little-endian
    let humidity = dataView.getInt32(4,true);
    let temperature = dataView.getInt32(8,true);
    let pressure = dataView.getInt32(12,true);
    let co2 = dataView.getInt32(16,true);
    let accelX = dataView.getInt32(20,true);
    let accelY = dataView.getInt32(24,true);
    let accelZ = dataView.getInt32(28,true);
    let gyroX = dataView.getInt32(32,true);
    let gyroY = dataView.getInt32(36,true);
    let gyroZ = dataView.getInt32(40,true);
    let ppgRed = dataView.getInt32(44,true);
    let ppgIR = dataView.getInt32(48,true);
    let ppgGreen = dataView.getInt32(52,true);
    let magnX = dataView.getInt32(56,true);
    let magnY = dataView.getInt32(60,true);
    let magnZ = dataView.getInt32(64,true);

    elements.timestamp.innerHTML = timestamp; 
    elements.humidity.innerHTML = (humidity/10000).toFixed(4); 
    elements.temperature.innerHTML = (temperature/10000).toFixed(4); 
    elements.pressure.innerHTML = (pressure/10000).toFixed(4);
    elements.co2.innerHTML = (co2/10000).toFixed(4);
    elements.accelX.innerHTML = (accelX/10000).toFixed(4);
    elements.accelY.innerHTML = (accelY/10000).toFixed(4);
    elements.accelZ.innerHTML = (accelZ/10000).toFixed(4);
    elements.gyroX.innerHTML = (gyroX/10000).toFixed(4);
    elements.gyroY.innerHTML = (gyroY/10000).toFixed(4);
    elements.gyroZ.innerHTML = (gyroZ/10000).toFixed(4);
    elements.ppgRed.innerHTML = (ppgRed).toFixed(0);
    elements.ppgIR.innerHTML = (ppgIR).toFixed(0);
    elements.ppgGreen.innerHTML = (ppgGreen).toFixed(0);
    elements.magnX.innerHTML = (magnX/10000).toFixed(4);
    elements.magnY.innerHTML = (magnY/10000).toFixed(4);
    elements.magnZ.innerHTML = (magnZ/10000).toFixed(4);

    if (labels.length >= DATA_LENGTH){
        labels.shift();

        sensorsData[0].shift();
        sensorsData[1].shift();
        sensorsData[2].shift();

    }
    labels.push(timestamp)
    // console.log(labels)

    sensorsData[0].push(accelX/10000)
    sensorsData[1].push(accelY/10000)
    sensorsData[2].push(accelZ/10000)

    // console.log(sensorsData)
}

function updateChart() {
    datasets = sensorsData.map((data, index) => {
        return {
            // label: `Line ${index + 1}`,
            data: data,
            borderColor: colors[index],
            borderWidth: 1,
            borderCapStyle: "butt",
            borderJoinStyle: "round",
            fill: false,
            pointRadius: 0,
            // hidden: index === 3 // always hide the 4th sensor 
        };
    });

    chart.data.datasets = datasets;
    chart.data.labels = labels;
    chart.update();

}

setInterval(updateChart, 20)


// ************************************************************


const ctx = document.getElementById('myChart');

let chart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: [],
        datasets: []
        // datasets: [
        //     {
        //         label: 'Linear interpolation (default)',
        //         data: datapoints,
        //         borderWidth: 1,
        //         borderCapStyle: "butt",
        //         borderJoinStyle: "round",
        //         fill: false,
        //         pointRadius: 0
        //     }
        // ]
    },
    options: {
        // parsing: false,
        // normalized: true,
        // color: 'rgb(255, 99, 132)',
        animation: false,
        responsive: true,
        plugins: {
            title: {
                display: false,
                text: 'Chart.js'
            },
            legend: {
                display: true,
            }
        },
        interaction: {
            intersect: false,
        },
        scales: {
            x: {
                display: true,
                title: {
                    display: true,
                    text: 'Time'
                },
                grid: {
                    borderColor: 'rgba(255,0,0,1)'
                }
            },
            y: {
                display: true,
                title: {
                    display: true,
                    text: 'Pressure'
                },
                // min: 850,
                // max: 1050
            }
        },
    },
});
